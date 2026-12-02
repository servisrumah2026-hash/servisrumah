"""Business profile ("Data Usaha"): one record (settings key "business") used by proof/receipt PDFs,
the public website footer + WhatsApp buttons, and the LocalBusiness structured data for Google."""
import re

from pydantic import BaseModel, Field, field_validator

DEFAULT_BUSINESS = {
    "name": "ServisRumah",
    "address": "",
    "phone": "0812-8052-324",
    "logo_photo_id": None,
    "whatsapp": "628128052324",
    "days_label": "Setiap hari",
    "opens": "08:00",
    "closes": "17:00",
    "region": "Bandung Raya",
    "maps_url": "",
    "google_review_url": "",
}


def normalize_whatsapp(value: str) -> str:
    """'0812-8052-324' / '+62 812…' / '812…' → '628128052324'."""
    digits = re.sub(r"\D", "", value)
    if digits.startswith("0"):
        return "62" + digits[1:]
    if digits.startswith("8"):
        return "62" + digits
    return digits


def hours_label(days_label: str, opens: str, closes: str) -> str:
    return f"{days_label} {opens.replace(':', '.')}–{closes.replace(':', '.')} WIB"


class BusinessProfile(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    address: str = Field(default="", max_length=200)
    phone: str = Field(min_length=6, max_length=30)
    logo_photo_id: str | None = None
    whatsapp: str = Field(default=DEFAULT_BUSINESS["whatsapp"], min_length=8, max_length=25)
    days_label: str = Field(default="Setiap hari", min_length=3, max_length=40)
    opens: str = Field(default="08:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    closes: str = Field(default="17:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    region: str = Field(default="Bandung Raya", min_length=3, max_length=60)
    maps_url: str = Field(default="", max_length=500)
    google_review_url: str = Field(default="", max_length=500)  # Google Business Profile "Minta ulasan" link

    @field_validator("name", "address", "phone", "days_label", "region", "maps_url", "google_review_url")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()

    @field_validator("whatsapp")
    @classmethod
    def _wa(cls, value: str) -> str:
        digits = normalize_whatsapp(value)
        if not re.fullmatch(r"62\d{8,13}", digits):
            raise ValueError("Nomor WhatsApp tidak valid, contoh: 0812-8052-324")
        return digits

    @field_validator("maps_url")
    @classmethod
    def _maps(cls, value: str) -> str:
        if value and not value.startswith("https://"):
            raise ValueError("Tautan Google Maps harus diawali https://")
        return value

    @field_validator("google_review_url")
    @classmethod
    def _review(cls, value: str) -> str:
        if value and not re.match(r"^https://(g\.page|maps\.app\.goo\.gl|goo\.gl|search\.google\.com|www\.google\.[a-z.]+)/", value):
            raise ValueError("Tempel link 'Minta ulasan' dari Google Business Profile (contoh: https://g.page/r/…/review)")
        return value


class PublicBusiness(BaseModel):
    """What the public website needs (no logo id)."""
    name: str
    address: str
    phone: str
    whatsapp: str
    days_label: str
    opens: str
    closes: str
    hours_label: str
    region: str
    maps_url: str


class BulkAssign(BaseModel):
    request_ids: list[str] = Field(min_length=1, max_length=100)
    technician_id: str
    force: bool = False


class BulkSlotIssue(BaseModel):
    date: str
    time_slot: str
    taken: int
    adding: int
    limit: int


class BulkAssignResult(BaseModel):
    assigned: list[str]
    skipped: list[str]
    slot_issues: list[BulkSlotIssue]
    needs_confirmation: bool


class SlotLoad(BaseModel):
    taken: int
    limit: int
    full: bool
