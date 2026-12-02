"""Automatic WhatsApp notifications (best-practice set) sent through the provider gateway.

Each event has an editable text (Super Admin → WhatsApp otomatis) with {placeholders}. Customer messages respect the
order's whatsapp_opt_in; every send is logged on the order (wa_log) and in the global `wa_outbox`. When the gateway is
not ready, callers fall back to the Meta Cloud API path (lib/whatsapp.py) or skip. Never raises.
"""
import logging
from datetime import datetime, timezone

from lib import wa_gateway
from lib.db import db

logger = logging.getLogger(__name__)

# event → (label, audience, when it fires, default text)
EVENTS: dict[str, tuple[str, str, str, str]] = {
    "welcome": ("Selamat datang pelanggan baru", "customer", "Pesanan pertama dari nomor HP ini",
                "Halo {nama}, selamat datang di {usaha}! 👋\n\nPesanan servis *{layanan}* Anda sudah kami terima dengan kode *{kode}*.\n"
                "Jadwal kunjungan: {jadwal}\n\nPantau status dan teknisi Anda di sini:\n{lacak}\n\n"
                "Simpan nomor ini agar kabar servis selalu masuk. Terima kasih sudah mempercayakan alat rumah Anda kepada kami 🙏"),
    "order_received": ("Pesanan diterima (pelanggan lama)", "customer", "Pesanan berikutnya dari pelanggan yang sama",
                       "Halo {nama}, terima kasih sudah memesan lagi di {usaha} 🙏\n\nPesanan *{kode}* ({layanan}) kami terima untuk {jadwal}.\nLacak pesanan: {lacak}"),
    "payment_visit": ("Pembayaran biaya kunjungan sukses", "customer", "Biaya kunjungan terverifikasi lunas",
                      "Pembayaran biaya kunjungan *{nominal}* untuk pesanan *{kode}* sudah terverifikasi ✅\n\nUnduh kuitansi resmi:\n{kuitansi}\n\n"
                      "Kami segera menugaskan teknisi terbaik untuk Anda."),
    "technician_assigned": ("Teknisi ditugaskan", "customer", "Operator menetapkan teknisi",
                            "Teknisi untuk pesanan *{kode}* sudah ditetapkan: *{teknisi}* 👨‍🔧\nJadwal kunjungan: {jadwal}\n\nLihat profil & rating teknisi: {lacak}"),
    "on_the_way": ("Teknisi dalam perjalanan", "customer", "Teknisi menekan Berangkat",
                   "{teknisi} sedang menuju alamat Anda untuk pesanan *{kode}* 🚗\n\nPantau perkiraan tiba: {lacak}"),
    "estimate": ("Rincian biaya siap disetujui", "customer", "Teknisi mengirim rincian biaya",
                 "Rincian biaya pesanan *{kode}* sudah siap 📋\nTotal: *{total}*\nSisa bayar (setelah dipotong biaya kunjungan): *{sisa}*\n\n"
                 "Mohon setujui atau tolak di sini: {lacak}"),
    "visit_reminder": ("Pengingat jadwal H-1", "customer", "Pukul 07.00 WIB sehari sebelum kunjungan",
                       "Pengingat ⏰ Besok teknisi kami datang untuk pesanan *{kode}*.\nJadwal: {jadwal}\nAlamat: {alamat}\n\n"
                       "Konfirmasi Anda ada di rumah: {hadir}\nPerlu ganti jadwal? {lacak}"),
    "payment_balance": ("Pelunasan sukses", "customer", "Sisa tagihan terverifikasi lunas",
                        "Pelunasan *{nominal}* untuk pesanan *{kode}* sudah kami terima ✅ Terima kasih!\n\nUnduh kuitansi resmi:\n{kuitansi}"),
    "balance_reminder": ("Pengingat sisa tagihan", "customer", "1, 3 dan 7 hari setelah servis selesai bila belum lunas",
                         "Halo {nama}, servis {layanan} pesanan *{kode}* sudah selesai, namun sisa tagihan *{sisa}* belum kami terima.\n\n"
                         "Bayar lewat QRIS, e-wallet atau transfer: {lacak}\nAbaikan pesan ini bila Anda sudah membayar 🙏"),
    "completed": ("Servis selesai + minta ulasan", "customer", "Teknisi menyelesaikan servis",
                  "Servis {layanan} pesanan *{kode}* telah selesai 🎉\n\nBukti servis & masa garansi (simpan untuk klaim):\n{bukti}\n\n"
                  "Bagaimana pelayanan {teknisi}? Beri bintang dalam 1 menit: {ulasan}\n\n{ulasan_google}"),
    "cancelled": ("Pesanan dibatalkan pelanggan", "customer", "Pelanggan membatalkan pesanan dari aplikasi",
                  "Pesanan *{kode}* ({layanan}) sudah dibatalkan sesuai permintaan Anda.\nAlasan: {alasan}\n\n{dana}\n"
                  "Butuh servis lagi kapan saja? Pesan di sini: {lacak}"),
    "tech_new_job": ("Teknisi: pekerjaan baru", "technician", "Teknisi ditugaskan ke pesanan",
                     "Halo {nama}, ada pekerjaan baru 🔧\n*{kode}* · {layanan} — {keluhan}\nJadwal: {jadwal}\nPelanggan: {nama_pelanggan}, {alamat}\n\nBuka panel: {panel}"),
    "tech_schedule_changed": ("Teknisi: jadwal berubah", "technician", "Jadwal pekerjaan dipindah",
                              "Halo {nama}, jadwal pekerjaan *{kode}* ({nama_pelanggan}) berubah menjadi *{jadwal}*.\nCek detail: {panel}"),
    "tech_job_cancelled": ("Teknisi: pesanan dibatalkan", "technician", "Pelanggan membatalkan pesanan yang ditugaskan",
                           "Halo {nama}, pesanan *{kode}* ({nama_pelanggan}, {jadwal}) DIBATALKAN pelanggan ❌\nAlasan: {alasan}\n\nTidak perlu berangkat. Cek panel: {panel}"),
    # ---- Operator copies: sent to every active number in Super Admin → Nomor tembusan operator ----
    "op_new_order": ("Operator: pesanan baru masuk", "staff", "Pelanggan membuat pesanan",
                     "🆕 *Pesanan baru {kode}*\n{nama_pelanggan} · {hp}\n{layanan}: {keluhan}\nJadwal: {jadwal}\nAlamat: {alamat}\nPeta: {peta}\n\nPanel: {panel}"),
    "op_needs_tech": ("Operator: pesanan butuh teknisi", "staff", "Tidak ada teknisi cocok otomatis / teknisi menolak",
                      "⚠️ *{kode} butuh teknisi*\n{alasan}\n{nama_pelanggan} · {hp}\n{layanan} · {jadwal}\nAlamat: {alamat}\n\nPilih teknisi di panel: {panel}"),
    "op_payment": ("Operator: pembayaran diterima", "staff", "Biaya kunjungan atau pelunasan terverifikasi",
                   "💰 *Pembayaran {jenis} diterima*\n{kode} · {nama_pelanggan}\nNominal: {nominal}\nStatus: {status}\n\nPanel: {panel}"),
    "op_cancelled": ("Operator: pesanan dibatalkan pelanggan", "staff", "Pelanggan membatalkan pesanan",
                     "❌ *{kode} dibatalkan pelanggan*\n{nama_pelanggan} · {hp}\nAlasan: {alasan}\n{dana}\nTeknisi: {teknisi}\n\nPanel: {panel}"),
    "op_rescheduled": ("Operator: jadwal diganti pelanggan", "staff", "Pelanggan memindah jadwal kunjungan",
                       "🔁 *{kode} ganti jadwal*\n{nama_pelanggan} · {hp}\nJadwal baru: {jadwal}\nTeknisi: {teknisi}\n\nPanel: {panel}"),
    "op_estimate_declined": ("Operator: rincian biaya ditolak", "staff", "Pelanggan menolak rincian biaya teknisi",
                             "🚫 *Rincian biaya {kode} ditolak*\n{nama_pelanggan} · {hp}\nTotal ditawarkan: {total}\nAlasan: {alasan}\n\nPanel: {panel}"),
    "op_on_the_way": ("Operator: teknisi berangkat", "staff", "Teknisi menekan Berangkat",
                      "🛵 *{teknisi} berangkat* ke {kode}\n{nama_pelanggan} · {hp}\nAlamat: {alamat}\nPeta: {peta}"),
    "op_completed": ("Operator: servis selesai", "staff", "Teknisi menyelesaikan servis",
                     "✅ *{kode} selesai* oleh {teknisi}\n{nama_pelanggan} · {layanan}\nTotal: {total} · Sisa tagihan: {sisa}\n\nPanel: {panel}"),
    "tech_depart_reminder": ("Teknisi: waktunya berangkat", "technician", "30 menit sebelum slot kunjungan",
                             "Waktunya berangkat ⏰ Kunjungan *{kode}* ({jadwal}) ke {nama_pelanggan}, {alamat}.\nKetuk *Berangkat* di panel: {panel}"),
}

PLACEHOLDERS = {
    "customer": ["nama", "kode", "layanan", "keluhan", "jadwal", "alamat", "teknisi", "lacak", "hadir", "nominal", "kuitansi",
                 "total", "sisa", "bukti", "ulasan", "ulasan_google", "usaha", "alasan", "dana"],
    "technician": ["nama", "nama_pelanggan", "kode", "layanan", "keluhan", "jadwal", "alamat", "panel", "usaha", "alasan"],
    "staff": ["nama_kontak", "nama_pelanggan", "hp", "kode", "layanan", "keluhan", "jadwal", "alamat", "peta", "teknisi", "status",
              "total", "sisa", "nominal", "jenis", "alasan", "dana", "panel", "usaha"],
}


async def templates() -> dict[str, dict]:
    stored = (await db.settings.find_one({"key": "wa_templates"}, {"_id": 0}) or {}).get("events", {})
    return {event: {"enabled": stored.get(event, {}).get("enabled", True), "text": stored.get(event, {}).get("text") or default}
            for event, (_, _, _, default) in EVENTS.items()}


def render(text: str, values: dict[str, str]) -> str:
    class Safe(dict):
        def __missing__(self, key: str) -> str:
            return "{" + key + "}"
    try:
        return text.format_map(Safe(values))
    except (ValueError, IndexError):  # stray braces in an edited text
        out = text
        for key, value in values.items():
            out = out.replace("{" + key + "}", value)
        return out


def _rupiah(amount: int) -> str:
    return "Rp " + f"{amount:,}".replace(",", ".")


async def _request_values(request) -> dict[str, str]:
    from lib.business import get_business
    from lib.email import _slot_text
    from lib.site import public_site_url

    site = public_site_url()
    business = await get_business()
    payment = request.payment
    estimate = payment.estimate if payment else None
    remaining = payment.balance_due if payment and payment.balance_due else (
        max(estimate.total - estimate.discount - estimate.promo_discount - payment.visit_fee, 0) if estimate else 0)
    return {
        "nama": request.customer_name.split(" ")[0] if request.customer_name.strip() else "Pelanggan",
        "nama_pelanggan": request.customer_name,
        "kode": request.request_code,
        "layanan": request.category_name,
        "keluhan": request.issue,
        "jadwal": _slot_text(request),
        "alamat": request.address,
        "teknisi": request.technician_name or "teknisi kami",
        "lacak": f"{site}/?lacak={request.id}",
        "hadir": f"{site}/?hadir={request.id}",
        "ulasan": f"{site}/?lacak={request.id}",
        "ulasan_google": (f"⭐ Puas dengan layanan kami? Bantu kami dengan ulasan di Google: {business.google_review_url}"
                          if business.google_review_url else ""),
        "bukti": f"{site}/api/service-requests/{request.id}/proof.pdf",
        "total": _rupiah(estimate.total) if estimate else "-",
        "sisa": _rupiah(remaining),
        "usaha": business.name,
    }


async def _log(event: str, phone: str, ok: bool | None, detail: str, request=None) -> None:
    status = "skipped" if ok is None else ("sent" if ok else "failed")
    now = datetime.now(timezone.utc)
    await db.wa_outbox.insert_one({"event": event, "to": wa_gateway.mask(phone), "phone_digits": wa_gateway.digits(phone), "status": status, "detail": detail,
                                   "request_code": request.request_code if request else "", "at": now})
    if request is not None and EVENTS[event][1] == "customer":
        await db.service_requests.update_one({"id": request.id}, {"$push": {"wa_log": {"$each": [
            {"kind": event, "status": status, "detail": detail, "message_id": None, "at": now}], "$slice": -30}}})


async def gateway_ready() -> bool:
    return wa_gateway.is_ready(await wa_gateway.get_config())


async def notify_customer(request_id: str, event: str, extra: dict[str, str] | None = None) -> bool:
    """Send one customer event. Returns True when the gateway accepted it."""
    from lib.service_requests import find_request_or_404

    try:
        request = await find_request_or_404(request_id)
        if not request.whatsapp_opt_in:
            await _log(event, request.phone, None, "Pelanggan tidak memilih kabar WhatsApp", request)
            return False
        template = (await templates())[event]
        if not template["enabled"]:
            return False
        if event == "welcome":
            earlier = await db.service_requests.count_documents({"phone": request.phone, "id": {"$ne": request.id}})
            if earlier:
                event, template = "order_received", (await templates())["order_received"]
                if not template["enabled"]:
                    return False
        values = {**await _request_values(request), **(extra or {})}
        if event in ("payment_visit", "payment_balance") and request.payment:
            from lib.site import public_site_url

            kind = "visit" if event == "payment_visit" else "balance"
            invoice = getattr(request.payment, kind)
            values["nominal"] = _rupiah(invoice.amount if invoice else 0)
            values["kuitansi"] = f"{public_site_url()}/api/service-requests/{request.id}/receipt/{kind}.pdf"
        ok, detail = await wa_gateway.send(request.phone, render(template["text"], values))
        await _log(event, request.phone, ok, detail, request)
        return ok
    except Exception as exc:  # background work: never break the caller
        logger.exception("wa notify customer %s failed: %s", event, exc)
        return False


async def notify_technician(technician_id: str | None, event: str, request_id: str, extra: dict[str, str] | None = None) -> bool:
    from lib.service_requests import find_request_or_404
    from lib.staff_access import login_url

    if not technician_id:
        return False
    try:
        template = (await templates())[event]
        technician = await db.technicians.find_one({"id": technician_id}, {"_id": 0, "name": 1, "phone": 1})
        if not template["enabled"] or not technician or not technician.get("phone"):
            return False
        request = await find_request_or_404(request_id)
        values = {**await _request_values(request), "nama": technician["name"].split(" ")[0], "panel": await login_url(), **(extra or {})}
        ok, detail = await wa_gateway.send(technician["phone"], render(template["text"], values))
        await _log(event, technician["phone"], ok, detail, request)
        return ok
    except Exception as exc:
        logger.exception("wa notify technician %s failed: %s", event, exc)
        return False


async def notify_staff(event: str, request_id: str, extra: dict[str, str] | None = None) -> int:
    """Copy an operator-level event to every active 'nomor tembusan'. Returns how many were accepted."""
    from lib.service_requests import find_request_or_404
    from lib.staff_access import login_url
    from models.service import STATUS_LABELS

    try:
        template = (await templates())[event]
        contacts = await db.wa_cc_contacts.find({"active": True}, {"_id": 0}).to_list(500)
        if not template["enabled"] or not contacts:
            return 0
        request = await find_request_or_404(request_id)
        point = request.customer_location
        peta = (f"https://www.google.com/maps/search/?api=1&query={point.lat},{point.lng}" if point
                else f"https://www.google.com/maps/search/?api=1&query={request.address.replace(' ', '+')}")
        values = {**await _request_values(request), "hp": request.phone, "peta": peta, "panel": await login_url(),
                  "status": STATUS_LABELS.get(request.status, request.status), "teknisi": request.technician_name or "belum ada",
                  "alasan": "", "dana": "", "jenis": "", "nominal": "", **(extra or {})}
        sent = 0
        for contact in contacts:
            ok, detail = await wa_gateway.send(contact["phone"], render(template["text"], {**values, "nama_kontak": contact["name"]}))
            await _log(event, contact["phone"], ok, detail, request)
            sent += int(ok)
        return sent
    except Exception as exc:
        logger.exception("wa notify staff %s failed: %s", event, exc)
        return 0


def spawn_staff(request_id: str, event: str, extra: dict[str, str] | None = None) -> None:
    from lib.whatsapp import spawn

    async def run() -> None:
        if await gateway_ready():
            await notify_staff(event, request_id, extra)
    spawn(run())


def spawn_customer(request_id: str, event: str, extra: dict[str, str] | None = None) -> None:
    from lib.whatsapp import spawn

    async def run() -> None:
        if await gateway_ready():
            await notify_customer(request_id, event, extra)
    spawn(run())


def spawn_technician(technician_id: str | None, event: str, request_id: str, extra: dict[str, str] | None = None) -> None:
    from lib.whatsapp import spawn

    async def run() -> None:
        if await gateway_ready():
            await notify_technician(technician_id, event, request_id, extra)
    spawn(run())


DEFAULT_QUICK_MESSAGES = [
    {"label": "Sedikit terlambat", "text": "Halo {nama}, mohon maaf teknisi kami sedikit terlambat sekitar 15–20 menit untuk pesanan {kode}. Terima kasih atas kesabarannya 🙏"},
    {"label": "Konfirmasi jadwal", "text": "Halo {nama}, kami ingin mengonfirmasi jadwal servis {layanan} ({kode}) pada {jadwal}. Apakah Bapak/Ibu ada di rumah? Mohon balas Ya/Tidak."},
    {"label": "Minta lokasi/foto", "text": "Halo {nama}, agar teknisi mudah menemukan rumah, boleh kirim lokasi (share location) dan foto depan rumah? Terima kasih."},
    {"label": "Suku cadang dipesan", "text": "Halo {nama}, suku cadang untuk pesanan {kode} sedang kami pesan. Kami kabari lagi begitu tersedia beserta jadwal pemasangannya."},
    {"label": "Terima kasih", "text": "Halo {nama}, terima kasih sudah menggunakan ServisRumah untuk pesanan {kode}. Bila ada kendala setelah servis, langsung hubungi kami di nomor ini ya 🙏"},
]


async def quick_messages() -> list[dict]:
    document = await db.settings.find_one({"key": "wa_quick_messages"}, {"_id": 0})
    return document["items"] if document and "items" in document else DEFAULT_QUICK_MESSAGES
