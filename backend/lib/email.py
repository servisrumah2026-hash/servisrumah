"""Customer emails via Emergent managed email (Resend): payment receipts and service proof, as secure links to the PDFs.
Recipients always come from the stored order; bodies are fixed server-side templates (no open relay)."""

import ipaddress
import logging
import os
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlparse

import httpx

from lib.db import db
from models.service import EmailLogEntry, ServiceRequest, utcnow

logger = logging.getLogger(__name__)

# Emergent managed email proxy — a constant on purpose so it survives deployment.
EMAIL_BASE_URL = "https://integrations.emergentagent.com"

# ---------- guardrail gate (from the managed-email playbook; never skip) ----------
_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", re.I)


def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)


def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = urlparse(low).hostname or ""
        if not _host_ok(host) or urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} ≠ real link host {real!r} (G3)")


async def _send(to: str, subject: str, html: str) -> str:
    """Returns the provider id. Raises RuntimeError with a short Indonesian reason on failure."""
    _assert_safe_email(subject, html)
    key = os.environ.get("EMERGENT_EMAIL_KEY", "")
    if not key:
        raise RuntimeError("Email belum dikonfigurasi")
    payload: dict = {"to": [to], "subject": subject, "html": html, "from_name": os.environ.get("EMAIL_FROM_NAME", "ServisRumah")}
    if os.environ.get("EMAIL_REPLY_TO"):
        payload["contact_email"] = os.environ["EMAIL_REPLY_TO"]
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": key}, json=payload)
        resp.raise_for_status()
        return resp.json().get("id", "")
    except httpx.HTTPStatusError as exc:
        try:
            body = exc.response.json()
        except ValueError:
            body = {}
        code = body.get("code", "")
        if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
            logger.warning("Email paused: %s (%s): %s", code, exc.response.status_code, body.get("message", ""))
            raise RuntimeError({"insufficient_credits": "kredit Emergent tidak cukup", "integration_disabled": "integrasi email dimatikan",
                                "daily_limit_reached": "batas harian tercapai"}[code]) from exc
        logger.error("Email send failed: %s %s", exc.response.status_code, exc.response.text)
        raise RuntimeError(f"penyedia email menolak ({exc.response.status_code})") from exc
    except httpx.HTTPError as exc:
        logger.error("Email send error: %s", exc)
        raise RuntimeError("koneksi ke penyedia email gagal") from exc


# ---------- templates ----------
def _app_url() -> str:
    from lib.site import public_site_url

    return public_site_url()


_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]


def _slot_text(request: ServiceRequest) -> str:
    from models.service import TIME_SLOT_LABELS

    year, month, day = map(int, request.preferred_date.split("-"))
    return f"{day} {_MONTHS[month - 1]} {year}, {TIME_SLOT_LABELS.get(request.time_slot, request.time_slot)}"


def _rupiah(amount: int) -> str:
    return "Rp " + f"{amount:,}".replace(",", ".")


def _layout(brand: str, greeting: str, lines: list[str], button_label: str, button_url: str, footer_extra: str = "",
            footer: str | None = None, second: tuple[str, str] | None = None, logo_url: str | None = None) -> str:
    logo_url = logo_url or f"{_app_url()}/logo.png"
    second_html = (f'<td style="padding-left:10px"><a href="{escape(second[1])}" style="display:inline-block;padding:11px 20px;border:1px solid #CBD5E1;border-radius:8px;'
                   f'font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#0F52BA;text-decoration:none">{escape(second[0])}</a></td>') if second else ""
    body = "".join(f'<p style="margin:0 0 12px;font-size:15px;line-height:22px;color:#334155">{line}</p>' for line in lines)
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:24px 0"><tr><td align="center">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #E2E8F0">'
        f'<tr><td style="background:#0F52BA;border-radius:12px 12px 0 0;padding:16px 24px;font-family:Arial,sans-serif;font-size:18px;font-weight:bold;color:#ffffff">'
        f'<img src="{escape(logo_url)}" width="36" height="36" alt="" style="vertical-align:middle;border-radius:8px;margin-right:10px;border:0">'
        f'<span style="vertical-align:middle">{escape(brand)}</span></td></tr>'
        f'<tr><td style="padding:24px;font-family:Arial,sans-serif"><p style="margin:0 0 16px;font-size:16px;color:#0F172A">{greeting}</p>{body}'
        f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0"><tr><td style="background:#0F52BA;border-radius:8px">'
        f'<a href="{escape(button_url)}" style="display:inline-block;padding:12px 22px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">{escape(button_label)}</a></td>{second_html}</tr></table>'
        f'<p style="margin:16px 0 0;font-size:12px;line-height:18px;color:#94A3B8">'
        f'{footer or f"Email ini dikirim otomatis oleh {escape(brand)} karena Anda mencantumkan alamat ini saat memesan servis. "}'
        f'{footer_extra}Kami tidak pernah meminta kata sandi atau data kartu lewat email.</p>'
        '</td></tr></table></td></tr></table>'
    )


async def _brand() -> str:
    from lib.business import get_business

    try:
        return (await get_business()).name or os.environ.get("EMAIL_FROM_NAME", "ServisRumah")
    except Exception:
        return os.environ.get("EMAIL_FROM_NAME", "ServisRumah")


async def _compose(request: ServiceRequest, kind: str) -> tuple[str, str]:
    brand = await _brand()
    name = escape(request.customer_name.split()[0] if request.customer_name.strip() else "Pelanggan")
    code = escape(request.request_code)
    if kind == "proof":
        url = f"{_app_url()}/api/service-requests/{request.id}/proof.pdf"
        lines = [f"Servis <strong>{escape(request.category_name)}</strong> untuk pesanan <strong>{code}</strong> telah selesai dikerjakan"
                 f"{' oleh ' + escape(request.technician_name) if request.technician_name else ''}.",
                 "Bukti servis berisi foto sebelum/sesudah, catatan pekerjaan, tanda tangan, dan masa garansi. Simpan untuk klaim garansi."]
        return f"Bukti servis {request.request_code} — {brand}", _layout(brand, f"Halo {name},", lines, "Unduh bukti servis (PDF)", url)
    track_url = f"{_app_url()}/?lacak={request.id}"
    if kind == "order_confirmation":
        fee = request.payment.visit if request.payment and request.payment.visit else None
        fee_line = (f"Biaya kunjungan <strong>{_rupiah(fee.amount)}</strong> {'sudah dibayar' if fee.status == 'paid' else 'menunggu pembayaran — selesaikan lewat tautan lacak'}; "
                    "nilainya dipotong dari tagihan bila perbaikan dilanjutkan.") if fee else "Tanpa biaya kunjungan untuk pesanan ini."
        lines = [f"Terima kasih, pesanan servis Anda sudah kami terima dengan kode <strong>{code}</strong>.",
                 f"<strong>Layanan:</strong> {escape(request.category_name)} — {escape(request.issue)}<br>"
                 f"<strong>Jadwal kunjungan:</strong> {escape(_slot_text(request))}<br>"
                 f"<strong>Alamat:</strong> {escape(request.address)}",
                 fee_line,
                 "Pantau status, teknisi yang ditugaskan, dan perkiraan tiba lewat tombol di bawah."]
        return f"Pesanan {request.request_code} diterima — {brand}", _layout(brand, f"Halo {name},", lines, "Lacak pesanan", track_url)
    if kind == "visit_reminder":
        who = (f"Teknisi kami, <strong>{escape(request.technician_name)}</strong>, akan datang" if request.technician_name
               else "Teknisi kami akan datang (nama teknisi dikabarkan begitu ditetapkan)")
        lines = [f"Mengingatkan jadwal servis <strong>{escape(request.category_name)}</strong> untuk pesanan <strong>{code}</strong> besok.",
                 f"<strong>Jadwal:</strong> {escape(_slot_text(request))}<br><strong>Alamat:</strong> {escape(request.address)}",
                 f"{who}. Mohon pastikan ada yang di rumah dan area alat mudah dijangkau.",
                 "Perlu ganti jadwal? Buka halaman lacak pesanan lewat tombol di bawah."]
        lines[-1] = "Tekan <strong>Ya, saya ada di rumah</strong> agar teknisi tahu kunjungan aman dilakukan. Perlu ganti jadwal? Tekan tombol di sebelahnya."
        return (f"Besok: kunjungan servis {request.request_code} — {brand}",
                _layout(brand, f"Halo {name},", lines, "Ya, saya ada di rumah", f"{_app_url()}/?hadir={request.id}", second=("Perlu ganti jadwal", track_url)))
    if kind == "balance_reminder":
        due = _rupiah(request.payment.balance_due or 0) if request.payment else _rupiah(0)
        lines = [f"Servis <strong>{escape(request.category_name)}</strong> untuk pesanan <strong>{code}</strong> sudah selesai, namun sisa tagihan <strong>{due}</strong> belum kami terima.",
                 "Pelunasan bisa dilakukan lewat QRIS, e-wallet, atau transfer bank pada halaman lacak pesanan. Abaikan email ini bila Anda sudah membayar."]
        return f"Pengingat pelunasan {request.request_code} — {brand}", _layout(brand, f"Halo {name},", lines, "Lunasi sekarang", track_url)
    payment_kind = "visit" if kind == "receipt_visit" else "balance"
    invoice = getattr(request.payment, payment_kind) if request.payment else None
    amount = _rupiah(invoice.amount if invoice else 0)
    label = "biaya kunjungan" if payment_kind == "visit" else "pelunasan"
    url = f"{_app_url()}/api/service-requests/{request.id}/receipt/{payment_kind}.pdf"
    lines = [f"Pembayaran {label} sebesar <strong>{amount}</strong> untuk pesanan <strong>{code}</strong> sudah kami terima. Terima kasih!",
             "Kuitansi resmi dapat diunduh dan dicetak lewat tombol di bawah."]
    return f"Kuitansi {label} {request.request_code} — {brand}", _layout(brand, f"Halo {name},", lines, "Unduh kuitansi (PDF)", url)


EMAIL_KINDS = {"receipt_visit": "Kuitansi biaya kunjungan", "receipt_balance": "Kuitansi pelunasan", "proof": "Bukti servis",
               "order_confirmation": "Konfirmasi pesanan", "balance_reminder": "Pengingat pelunasan", "visit_reminder": "Pengingat jadwal kunjungan"}


async def send_customer_document(request_id: str, kind: str) -> EmailLogEntry:
    """Send one document email to the address on the order and log the outcome on the order. Never raises."""
    from lib.service_requests import find_request_or_404

    request = await find_request_or_404(request_id)
    entry = EmailLogEntry(kind=kind, to=request.email, status="skipped", at=utcnow())
    if not request.email:
        entry.detail = "Pelanggan tidak mengisi email"
        return entry
    try:
        subject, html = await _compose(request, kind)
        entry.provider_id = await _send(request.email, subject, html)
        entry.status = "sent"
    except Exception as exc:  # logged on the order for the operator
        entry.status = "failed"
        entry.detail = str(exc)[:200]
    await db.service_requests.update_one({"id": request_id}, {"$push": {"email_log": {"$each": [entry.model_dump()], "$slice": -20}}})
    return entry


def send_in_background(request_id: str, kind: str) -> None:
    import asyncio

    from lib.service_requests import _BACKGROUND

    task = asyncio.create_task(send_customer_document(request_id, kind))
    _BACKGROUND.add(task)
    task.add_done_callback(_BACKGROUND.discard)
    send_wa_for_document(request_id, kind)


def send_wa_for_document(request_id: str, kind: str) -> None:
    """The WhatsApp twin of a customer email — sent whether or not the customer gave an email."""
    wa_event = {"order_confirmation": "welcome", "receipt_visit": "payment_visit", "receipt_balance": "payment_balance"}.get(kind)
    if wa_event:
        from lib.wa_notify import spawn_customer

        spawn_customer(request_id, wa_event)


async def send_temporary_password(to: str, name: str, temporary: str, login_link: str) -> None:
    """Lupa kata sandi: a one-time temporary password the staff member must change right after logging in."""
    brand = await _brand()
    html = _layout(
        brand,
        f"Halo {escape(name)},",
        [
            "Ada permintaan atur ulang kata sandi untuk akun tim Anda. Pakai kata sandi sementara ini untuk masuk:",
            f'<span style="display:inline-block;padding:10px 16px;border-radius:8px;background:#F1F5F9;font-family:Consolas,monospace;font-size:20px;font-weight:bold;letter-spacing:1px;color:#0F172A">{escape(temporary)}</span>',
            "Setelah masuk, Anda langsung diminta membuat kata sandi baru. Kata sandi lama tidak berlaku lagi.",
            "Kalau Anda tidak meminta ini, segera masuk dengan kata sandi sementara di atas lalu ganti kata sandi, dan kabari pemilik usaha.",
        ],
        "Masuk ke panel tim",
        login_link,
        footer=f"Email ini dikirim otomatis oleh {escape(brand)} karena ada permintaan lupa kata sandi untuk akun tim Anda. ",
    )
    await _send(to, f"Kata sandi sementara akun {brand}", html)


async def send_application_received(to: str, name: str, code: str) -> None:
    brand = await _brand()
    html = _layout(brand, f"Halo {escape(name)},", [
        f"Terima kasih sudah mendaftar menjadi teknisi {escape(brand)}. Nomor pendaftaran Anda <b>{escape(code)}</b>.",
        "Tim kami akan meninjau data dan dokumen Anda dalam 1–3 hari kerja. Hasilnya kami kirim ke email ini. Anda juga bisa mengecek status kapan saja dengan nomor pendaftaran dan email ini.",
    ], "Cek status pendaftaran", f"{_app_url()}/daftar-teknisi/status",
        footer=f"Email ini dikirim otomatis oleh {escape(brand)} karena alamat ini dipakai untuk mendaftar sebagai teknisi. ")
    await _send(to, f"Pendaftaran teknisi {code} kami terima", html)


async def send_application_approved(to: str, name: str, email: str, password: str, login_link: str) -> None:
    brand = await _brand()
    html = _layout(brand, f"Selamat, {escape(name)}!", [
        f"Pendaftaran Anda sebagai teknisi {escape(brand)} <b>disetujui</b>. Akun panel tim Anda sudah aktif.",
        f"Email login: <b>{escape(email)}</b><br>Kata sandi awal: "
        f'<span style="display:inline-block;padding:4px 10px;border-radius:6px;background:#F1F5F9;font-family:Consolas,monospace;font-weight:bold">{escape(password)}</span>',
        "Saat pertama masuk, Anda diminta membuat kata sandi baru. Setelah itu pasang aplikasi ServisRumah Tim di HP dan nyalakan notifikasi agar tidak ketinggalan pekerjaan.",
    ], "Masuk ke panel tim", login_link,
        footer=f"Email ini dikirim otomatis oleh {escape(brand)} karena pendaftaran teknisi Anda disetujui. ")
    await _send(to, f"Selamat bergabung di {brand}", html)


async def send_application_rejected(to: str, name: str, note: str) -> None:
    brand = await _brand()
    html = _layout(brand, f"Halo {escape(name)},", [
        f"Terima kasih atas minat Anda bergabung sebagai teknisi {escape(brand)}. Untuk saat ini pendaftaran Anda <b>belum dapat kami terima</b>.",
        f"Catatan dari tim kami: <i>{escape(note)}</i>",
        "Anda boleh mendaftar lagi setelah melengkapi hal di atas.",
    ], "Daftar lagi", f"{_app_url()}/daftar-teknisi",
        footer=f"Email ini dikirim otomatis oleh {escape(brand)} karena alamat ini dipakai untuk mendaftar sebagai teknisi. ")
    await _send(to, f"Hasil pendaftaran teknisi {brand}", html)


def human_day(date: str) -> str:
    year, month, day = map(int, date.split("-"))
    return f"{day} {_MONTHS[month - 1]} {year}"


async def send_application_interview(to: str, name: str, code: str, kind_label: str, date: str, time: str, location: str, note: str,
                                     reminder: bool = False, attend_token: str | None = None) -> None:
    brand = await _brand()
    year, month, day = map(int, date.split("-"))
    intro = (f"Pengingat: <b>besok</b> jadwal {escape(kind_label.lower())} pendaftaran teknisi Anda ({escape(code)})." if reminder
             else f"Pendaftaran teknisi Anda ({escape(code)}) lolos tahap berkas. Kami mengundang Anda untuk <b>{escape(kind_label.lower())}</b>:")
    lines = [
        intro,
        f"<b>{day} {_MONTHS[month - 1]} {year}, pukul {escape(time)} WIB</b><br>Tempat: {escape(location)}",
    ]
    if note:
        lines.append(f"Catatan: {escape(note)}")
    lines.append("Mohon datang tepat waktu dan membawa KTP asli. Jika berhalangan, balas email ini atau hubungi kami lewat WhatsApp.")
    status_link = (f"{_app_url()}/daftar-teknisi/status", "Cek status pendaftaran")
    if attend_token:
        lines.append("Tekan <b>Saya akan hadir</b> di bawah agar tim penilai tahu Anda datang. Berhalangan? Tekan tombol yang sama lalu pilih <b>Minta jadwal lain</b>.")
        button = ("Saya akan hadir / ubah jadwal", f"{_app_url()}/daftar-teknisi/hadir?t={attend_token}")
        second = (status_link[1], status_link[0])
    else:
        button, second = (status_link[1], status_link[0]), None
    html = _layout(brand, f"Halo {escape(name)},", lines, button[0], button[1], second=second,
                   footer=f"Email ini dikirim otomatis oleh {escape(brand)} karena alamat ini dipakai untuk mendaftar sebagai teknisi. ")
    subject = f"Besok: {kind_label.lower()} teknisi {brand}" if reminder else f"Jadwal {kind_label.lower()} teknisi {brand}"
    await _send(to, subject, html)
