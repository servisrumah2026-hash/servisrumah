"""Generic HTTP WhatsApp gateway (Bizeto, Fonnte, Wablas, … — whatever the provider's docs say).

The super admin copies the send URL, auth header/scheme and field names from the provider's API documentation
into Super Admin → WhatsApp otomatis; the token is the WA_GATEWAY_TOKEN secret. Nothing about the provider's
contract is hard-coded here, so switching provider is a settings change.
"""
import json
import logging
import os
import re

import httpx

from lib.db import db
from models.wa import WaGatewayConfig

logger = logging.getLogger(__name__)


# Verified BiZETO contract (checked against its live API, 30 Nov 2026). Used as the fallback when the token is set
# but the database (preview and production have separate copies) holds no usable send URL.
BIZETO_DEFAULTS = {
    "enabled": True, "provider_name": "BiZETO", "send_url": "https://bizeto.samkarsa.com/api/v1/gateway/send/text",
    "auth_header": "X-API-Key", "auth_scheme": "", "phone_field": "phone", "message_field": "message",
    "phone_format": "62", "body_format": "json", "extra_fields": "",
}
BIZETO_SEND_PATH = "/api/v1/gateway/send/text"


async def get_config() -> WaGatewayConfig:
    document = await db.settings.find_one({"key": "wa_gateway"}, {"_id": 0, "key": 0}) or {}
    saved = {k: v for k, v in document.items() if k in WaGatewayConfig.model_fields}
    url = str(saved.get("send_url") or "")
    if token().startswith("bzt_"):
        if not url:
            # No usable send URL on this environment (never completed): run on the verified BiZETO settings.
            saved = dict(BIZETO_DEFAULTS)
        elif "bizeto." in url and BIZETO_SEND_PATH not in url:
            # A BiZETO dashboard page was pasted instead of the API endpoint: correct it.
            saved = {**saved, **{k: v for k, v in BIZETO_DEFAULTS.items() if k != "enabled"}}
    return WaGatewayConfig.model_construct(**{**WaGatewayConfig().model_dump(), **saved})


def token() -> str:
    return os.environ.get("WA_GATEWAY_TOKEN", "").strip()


def is_ready(config: WaGatewayConfig) -> bool:
    return bool(config.enabled and config.send_url and token())


def format_phone(phone: str, style: str) -> str | None:
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("0"):
        digits = "62" + digits[1:]
    elif digits.startswith("8"):
        digits = "62" + digits
    if not (digits.startswith("62") and 10 <= len(digits) <= 15):
        return None
    return {"62": digits, "+62": "+" + digits, "0": "0" + digits[2:]}[style]


def digits(phone: str) -> str:
    """Searchable local form without the country code: 0812-3456 / +62 812… → 8123456…"""
    value = re.sub(r"\D", "", phone)
    return value[2:] if value.startswith("62") else value.lstrip("0")


def mask(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    return digits[:5] + "****" + digits[-3:] if len(digits) > 8 else "****"


def _looks_failed(payload: object) -> str:
    """Many gateways answer HTTP 200 with {"status": false, "reason": "…"}; surface that as a failure."""
    if isinstance(payload, dict):
        for key in ("status", "success", "ok"):
            if payload.get(key) in (False, "false", "error", "failed", 0):
                return str(payload.get("reason") or payload.get("message") or payload.get("error") or payload.get("detail") or "Ditolak penyedia")[:200]
    return ""


async def send(phone: str, text: str, config: WaGatewayConfig | None = None) -> tuple[bool, str]:
    """Returns (ok, detail). Never raises."""
    config = config or await get_config()
    if not is_ready(config):
        return False, "Gateway WhatsApp belum aktif"
    to = format_phone(phone, config.phone_format)
    if to is None:
        return False, "Format nomor tidak valid"
    body: dict = json.loads(config.extra_fields) if config.extra_fields else {}
    body[config.phone_field] = to
    body[config.message_field] = text
    headers = {}
    if config.auth_header:
        headers[config.auth_header] = f"{config.auth_scheme} {token()}".strip()
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            if config.body_format == "form":
                response = await client.post(config.send_url, data=body, headers=headers)
            else:
                response = await client.post(config.send_url, json=body, headers=headers)
    except httpx.HTTPError as exc:
        logger.warning("wa gateway: %s", type(exc).__name__)
        return False, f"Tidak bisa menghubungi {config.provider_name}"
    try:
        payload = response.json()
    except ValueError:
        payload = response.text[:200]
    if response.status_code in (404, 405):
        return False, (f"Alamat API salah (HTTP {response.status_code}) — gunakan alamat endpoint kirim pesan dari dokumentasi API, "
                       "bukan alamat halaman dashboard. Untuk BiZETO klik tombol Isi otomatis BiZETO.")
    if response.status_code >= 400:
        reason = _looks_failed(payload) or (re.sub(r"<[^>]+>|\s+", " ", payload).strip()[:120] if isinstance(payload, str) else "")
        return False, f"{config.provider_name} menolak (HTTP {response.status_code}){': ' + reason if reason else ''}"[:200]
    failed = _looks_failed(payload)
    return (False, failed) if failed else (True, "")
