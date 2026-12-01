"""WhatsApp automation: provider gateway settings (e.g. Bizeto, Fonnte, Wablas — any HTTP API), editable message
templates per event, test send and the outbox log. Super admin only."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

PhoneFormat = Literal["62", "+62", "0"]
BodyFormat = Literal["json", "form"]
Audience = Literal["customer", "technician", "staff"]


class WaGatewayConfig(BaseModel):
    """Non-secret provider settings, copied from the provider's API documentation. The token lives in the
    WA_GATEWAY_TOKEN secret (never in the database)."""
    enabled: bool = False
    provider_name: str = Field(default="Bizeto", max_length=40)
    send_url: str = Field(default="", max_length=300)
    auth_header: str = Field(default="Authorization", max_length=60, pattern=r"^[A-Za-z0-9-]*$")
    auth_scheme: str = Field(default="Bearer", max_length=20)
    phone_field: str = Field(default="phone", min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")
    message_field: str = Field(default="message", min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")
    phone_format: PhoneFormat = "62"
    body_format: BodyFormat = "json"
    extra_fields: str = Field(default="", max_length=1000)  # JSON object merged into every request, e.g. {"device":"…"}

    @field_validator("send_url")
    @classmethod
    def _url(cls, value: str) -> str:
        value = value.strip()
        if value and not value.startswith("https://"):
            raise ValueError("Alamat API harus diawali https://")
        return value

    @field_validator("extra_fields")
    @classmethod
    def _extra(cls, value: str) -> str:
        import json

        value = value.strip()
        if value:
            try:
                parsed = json.loads(value)
            except json.JSONDecodeError as exc:
                raise ValueError("Kolom tambahan harus JSON, contoh {\"device\": \"628…\"}") from exc
            if not isinstance(parsed, dict):
                raise ValueError("Kolom tambahan harus berupa objek JSON { … }")
        return value


class WaGatewayStatus(WaGatewayConfig):
    token_set: bool
    ready: bool  # enabled + URL + token → messages really go out
    meta_fallback: bool  # Meta Cloud API keys present (used only when the gateway is not ready)


class WaTest(BaseModel):
    phone: str = Field(min_length=8, max_length=25)
    text: str = Field(default="", max_length=1000)


class WaTestResult(BaseModel):
    ok: bool
    detail: str


class WaTemplate(BaseModel):
    event: str
    label: str
    audience: Audience
    when: str
    enabled: bool
    text: str
    default_text: str
    placeholders: list[str]


class WaTemplateUpdate(BaseModel):
    enabled: bool
    text: str = Field(min_length=5, max_length=1500)


class WaOutboxEntry(BaseModel):
    event: str
    label: str
    to: str  # masked, e.g. 62812****324
    status: Literal["sent", "failed", "skipped"]
    detail: str = ""
    request_code: str = ""
    at: datetime
    audience: Audience = "customer"
    customer_name: str = ""
    customer_phone: str = ""  # super admin only
    technician_name: str = ""


class ManualWaMessage(BaseModel):
    """Staff → customer one-off WhatsApp from the order detail."""
    text: str = Field(min_length=2, max_length=1000)


class ManualWaResult(BaseModel):
    ok: bool
    detail: str


class WaCcContactInput(BaseModel):
    """A 'nomor tembusan operator': receives operator-level WhatsApp copies (backup / fast response)."""
    name: str = Field(min_length=2, max_length=60)
    phone: str = Field(min_length=8, max_length=20)
    note: str = Field(default="", max_length=80)  # e.g. area served — future geo routing
    active: bool = True


class WaCcContact(WaCcContactInput):
    id: str
    created_at: datetime


class WaQuickMessage(BaseModel):
    """Preset for the order-detail "Kirim WhatsApp" dialog. Placeholders: {nama} {kode} {layanan} {jadwal} {teknisi}."""
    label: str = Field(min_length=2, max_length=30)
    text: str = Field(min_length=5, max_length=1000)


class WaQuickMessageSet(BaseModel):
    items: list[WaQuickMessage] = Field(max_length=12)
