"""WhatsApp Cloud API (Meta) — business-initiated template messages for win-back promo codes.

Needs WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID. The template (default `winback_promo`, language `id`)
must be APPROVED in WhatsApp Manager with 4 body variables: {{1}} first name, {{2}} code, {{3}} discount %, {{4}} valid until.
"""

import logging
import os
import re

import httpx

logger = logging.getLogger(__name__)
GRAPH_VERSION = "v26.0"
KNOWN_ERRORS = {
    132001: "Template belum disetujui / nama atau bahasa template salah",
    131026: "Nomor tidak terdaftar di WhatsApp atau tidak bisa menerima pesan",
    131047: "Di luar jendela 24 jam — wajib memakai template yang disetujui",
    131056: "Terlalu banyak pesan ke nomor ini, coba lagi nanti",
    190: "Token akses Meta tidak valid atau kedaluwarsa",
    100: "Parameter tidak valid (cek Phone Number ID / isi template)",
}


def template_name() -> str:
    return os.environ.get("WHATSAPP_TEMPLATE_NAME", "").strip() or "winback_promo"


def template_language() -> str:
    return os.environ.get("WHATSAPP_TEMPLATE_LANGUAGE", "").strip() or "id"


def whatsapp_configured() -> bool:
    return bool(os.environ.get("WHATSAPP_ACCESS_TOKEN", "").strip() and os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "").strip())


def wa_number(phone: str) -> str | None:
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    return digits if digits.startswith("62") and 10 <= len(digits) <= 15 else None


async def send_winback_template(client: httpx.AsyncClient, phone: str, first_name: str, code: str, percent: int, valid_until: str) -> tuple[str | None, str]:
    """Returns (message_id, error). message_id `wamid…` means Meta accepted it (delivery is not guaranteed)."""
    to = wa_number(phone)
    if to is None:
        return None, "Format nomor tidak valid"
    body = {
        "messaging_product": "whatsapp", "recipient_type": "individual", "to": to, "type": "template",
        "template": {"name": template_name(), "language": {"code": template_language()},
                     "components": [{"type": "body", "parameters": [{"type": "text", "text": value} for value in (first_name, code, str(percent), valid_until)]}]},
    }
    url = f"https://graph.facebook.com/{GRAPH_VERSION}/{os.environ['WHATSAPP_PHONE_NUMBER_ID'].strip()}/messages"
    try:
        response = await client.post(url, json=body, headers={"Authorization": f"Bearer {os.environ['WHATSAPP_ACCESS_TOKEN'].strip()}"})
    except httpx.HTTPError as exc:
        logger.error("whatsapp send: %s", exc)
        return None, "WhatsApp tidak dapat dihubungi"
    try:
        data = response.json()
    except ValueError:
        data = {}
    if response.is_error:
        error = data.get("error", {}) if isinstance(data, dict) else {}
        code_num = error.get("code")
        logger.error("whatsapp send %s: code=%s", response.status_code, code_num)
        return None, KNOWN_ERRORS.get(code_num, f"Ditolak WhatsApp (kode {code_num or response.status_code})")
    messages = data.get("messages") or [{}]
    return messages[0].get("id"), ""


async def send_template(client: httpx.AsyncClient, phone: str, name: str, values: list[str]) -> tuple[str | None, str]:
    to = wa_number(phone)
    if to is None:
        return None, "Format nomor tidak valid"
    body = {"messaging_product": "whatsapp", "recipient_type": "individual", "to": to, "type": "template",
            "template": {"name": name, "language": {"code": template_language()},
                         "components": [{"type": "body", "parameters": [{"type": "text", "text": value} for value in values]}]}}
    url = f"https://graph.facebook.com/{GRAPH_VERSION}/{os.environ['WHATSAPP_PHONE_NUMBER_ID'].strip()}/messages"
    try:
        response = await client.post(url, json=body, headers={"Authorization": f"Bearer {os.environ['WHATSAPP_ACCESS_TOKEN'].strip()}"})
    except httpx.HTTPError as exc:
        logger.error("whatsapp send: %s", exc)
        return None, "WhatsApp tidak dapat dihubungi"
    try:
        data = response.json()
    except ValueError:
        data = {}
    if response.is_error:
        code_num = (data.get("error", {}) if isinstance(data, dict) else {}).get("code")
        logger.error("whatsapp send %s: code=%s", response.status_code, code_num)
        return None, KNOWN_ERRORS.get(code_num, f"Ditolak WhatsApp (kode {code_num or response.status_code})")
    return (data.get("messages") or [{}])[0].get("id"), ""


STATUS_TEMPLATES = {
    # env override, default name, body variables (must match the approved Utility template order)
    "on_the_way": ("WHATSAPP_TEMPLATE_ON_THE_WAY", "status_on_the_way"),   # {{1}} nama, {{2}} teknisi, {{3}} kode, {{4}} link lacak
    "completed": ("WHATSAPP_TEMPLATE_COMPLETED", "status_completed"),       # {{1}} nama, {{2}} kode, {{3}} link bukti PDF
    "estimate": ("WHATSAPP_TEMPLATE_ESTIMATE", "estimate_ready"),          # {{1}} nama, {{2}} kode, {{3}} total, {{4}} sisa bayar — isi template: "Balas SETUJU atau TOLAK"
    "visit_reminder": ("WHATSAPP_TEMPLATE_VISIT_REMINDER", "visit_reminder"),  # {{1}} nama, {{2}} kode, {{3}} jadwal, {{4}} teknisi — isi: "Balas HADIR bila Anda ada di rumah"
}


def status_template(kind: str) -> str:
    env, default = STATUS_TEMPLATES[kind]
    return os.environ.get(env, "").strip() or default


async def send_status_update(request_id: str, kind: str) -> None:
    """Background task after a status change. Never raises; outcome is appended to the request's wa_log."""
    from lib.db import db
    from lib.service_requests import find_request_or_404
    from models.service import WaLogEntry

    from lib import wa_notify

    if await wa_notify.gateway_ready():  # provider gateway (Bizeto, …) takes over with the editable texts
        await wa_notify.notify_customer(request_id, kind)
        return
    try:
        request = await find_request_or_404(request_id)
        if not request.whatsapp_opt_in:
            entry = WaLogEntry(kind=kind, status="skipped", detail="Pelanggan tidak memilih kabar WhatsApp")
        elif not whatsapp_configured():
            entry = WaLogEntry(kind=kind, status="skipped", detail="WhatsApp belum dihubungkan")
        else:
            from lib.site import public_site_url

            app_url = public_site_url()
            first = request.customer_name.split(" ")[0]
            if kind == "on_the_way":
                values = [first, request.technician_name or "Teknisi kami", request.request_code, f"{app_url}/#tracking-section"]
            elif kind == "visit_reminder":
                from lib.email import _slot_text

                values = [first, request.request_code, _slot_text(request), request.technician_name or "teknisi kami"]
            elif kind == "estimate":
                estimate, payment = request.payment.estimate, request.payment
                remaining = max(estimate.total - estimate.discount - estimate.promo_discount - payment.visit_fee, 0)
                values = [first, request.request_code, idr(estimate.total), idr(remaining)]
            else:
                values = [first, request.request_code, f"{app_url}/api/service-requests/{request.id}/proof.pdf"]
            async with httpx.AsyncClient(timeout=20) as client:
                message_id, error = await send_template(client, request.phone, status_template(kind), values)
            entry = WaLogEntry(kind=kind, status="sent" if message_id else "failed", detail=error, message_id=message_id)
        await db.service_requests.update_one({"id": request_id}, {"$push": {"wa_log": entry.model_dump()}})
    except Exception as exc:  # background task: log, never crash the request
        logger.exception("whatsapp status update failed: %s", exc)


async def send_staff_welcome(phone: str, name: str, url: str, email: str, password: str) -> str:
    """Template {{1}} nama, {{2}} tautan login, {{3}} email, {{4}} kata sandi awal. Returns "sent", "skipped" or the failure reason."""
    from lib import wa_gateway

    config = await wa_gateway.get_config()
    if wa_gateway.is_ready(config):
        ok, detail = await wa_gateway.send(phone, f"Halo {name.split(' ')[0]}, selamat bergabung di tim ServisRumah! 🎉\n\nMasuk ke panel tim: {url}\nEmail: {email}\n"
                                                  f"Kata sandi awal: {password}\n\nSegera ganti kata sandi setelah masuk pertama kali.", config)
        return "sent" if ok else (detail or "failed")
    if not whatsapp_configured():
        return "skipped"
    template = os.environ.get("WHATSAPP_TEMPLATE_STAFF_WELCOME", "").strip() or "staff_welcome"
    async with httpx.AsyncClient(timeout=15) as client:
        message_id, error = await send_template(client, phone, template, [name.split(" ")[0], url, email, password])
    return "sent" if message_id else (error or "failed")


async def send_interview_reminder(phone: str, name: str, kind_label: str, when: str, location: str) -> str:
    """Template {{1}} nama, {{2}} jenis (wawancara/uji praktik), {{3}} tanggal & jam, {{4}} tempat."""
    from lib import wa_gateway

    config = await wa_gateway.get_config()
    if wa_gateway.is_ready(config):
        ok, detail = await wa_gateway.send(phone, f"Halo {name.split(' ')[0]}, pengingat {kind_label.lower()} ServisRumah besok ⏰\nWaktu: {when}\nTempat: {location}\n\n"
                                                  "Mohon datang 10 menit lebih awal dan bawa KTP. Sampai jumpa!", config)
        return "sent" if ok else (detail or "failed")
    if not whatsapp_configured():
        return "skipped"
    template = os.environ.get("WHATSAPP_TEMPLATE_INTERVIEW_REMINDER", "").strip() or "interview_reminder"
    async with httpx.AsyncClient(timeout=15) as client:
        message_id, error = await send_template(client, phone, template, [name.split(" ")[0], kind_label.lower(), when, location])
    return "sent" if message_id else (error or "failed")


def idr(value: int) -> str:
    return "Rp " + f"{value:,}".replace(",", ".")


async def send_text(phone: str, text: str) -> str:
    """Free-form reply — only valid inside the 24h window opened by the customer's own message."""
    if not whatsapp_configured() or wa_number(phone) is None:
        return "skipped"
    url = f"https://graph.facebook.com/{GRAPH_VERSION}/{os.environ['WHATSAPP_PHONE_NUMBER_ID'].strip()}/messages"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url, json={"messaging_product": "whatsapp", "to": wa_number(phone), "type": "text", "text": {"body": text}},
                                         headers={"Authorization": f"Bearer {os.environ['WHATSAPP_ACCESS_TOKEN'].strip()}"})
        return "sent" if response.is_success else f"failed {response.status_code}"
    except httpx.HTTPError as exc:
        logger.error("whatsapp text: %s", exc)
        return "failed"


def spawn(coro) -> None:
    """Fire-and-forget with a kept reference."""
    import asyncio

    task = asyncio.create_task(coro)
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)


_TASKS: set = set()
