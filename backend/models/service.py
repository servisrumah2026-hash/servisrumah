from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field, model_validator

from models.payment import PaymentInfo


TimeSlot = Literal["pagi", "siang", "sore"]
RequestStatus = Literal[
    "awaiting_payment", "pending", "accepted", "assigned", "on_the_way", "in_progress", "completed", "cancelled"
]

STATUS_LABELS: dict[str, str] = {
    "awaiting_payment": "Menunggu pembayaran",
    "pending": "Menunggu konfirmasi",
    "accepted": "Dikonfirmasi",
    "assigned": "Teknisi ditugaskan",
    "on_the_way": "Teknisi dalam perjalanan",
    "in_progress": "Sedang dikerjakan",
    "completed": "Selesai",
    "cancelled": "Dibatalkan",
}
CLOSED_STATUSES = {"completed", "cancelled"}
TIME_SLOT_LABELS: dict[str, str] = {"pagi": "pagi (08.00–11.00)", "siang": "siang (11.00–14.00)", "sore": "sore (14.00–17.00)"}
ACTIVE_STATUSES = ["accepted", "assigned", "on_the_way", "in_progress"]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ServiceCategory(BaseModel):
    id: str
    name: str
    description: str
    price_estimate: str
    icon_key: str


class StatusEvent(BaseModel):
    status: RequestStatus
    label: str
    note: str = ""
    at: datetime = Field(default_factory=utcnow)


class WaLogEntry(BaseModel):
    kind: str  # Meta kinds (on_the_way, completed, estimate, reply, visit_reminder, presence) + lib/wa_notify EVENTS keys
    status: Literal["sent", "failed", "skipped", "received"]
    detail: str = ""
    message_id: str | None = None
    at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TechnicianSuggestion(BaseModel):
    technician_id: str
    name: str
    specialty: str
    score: int  # 0–100
    skill_match: Literal["match", "general", "none"]
    slot_taken: int
    slot_limit: int
    distance_km: float | None
    distance_from: str  # "posisi langsung", "kunjungan lain hari itu", ""
    reasons: list[str]


class TechnicianPerformance(BaseModel):
    technician_id: str
    name: str
    specialty: str
    active: bool
    assigned: int
    completed: int
    cancelled: int
    completion_rate: float | None  # completed / (completed + cancelled), None when nothing closed yet
    avg_travel_minutes: float | None  # on_the_way → in_progress
    on_time_rate: float | None  # arrived (in_progress) before the end of the booked slot
    avg_rating: float | None
    rating_count: int


class PerformanceReport(BaseModel):
    days: int
    technicians: list[TechnicianPerformance]


class GeoPoint(BaseModel):
    """Customer's shared GPS position (browser geolocation) — used for the technician's route."""
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)
    # How the point was set: gps (own phone), pin (map), link (Google Maps link), occupant (person at the house).
    source: Literal["", "gps", "pin", "link", "occupant"] = ""


class ServiceRequestCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    email: str = Field(default="", max_length=120, pattern=r"^$|^[^@\s]+@[^@\s]+\.[^@\s]+$")  # optional
    category_id: str
    issue: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=10, max_length=500)
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot
    notes: str = Field(default="", max_length=1000)
    photo_ids: list[str] = Field(default_factory=list, max_length=6)
    customer_location: GeoPoint | None = None
    promo_code: str = Field(default="", max_length=20)
    whatsapp_opt_in: bool = True  # customer agreed to status updates on WhatsApp
    terms_accepted: bool = False  # explicit consent to Syarat & Ketentuan + Kebijakan Privasi (UU PDP Pasal 20 & 22)


class ServiceRating(BaseModel):
    stars: int = Field(ge=1, le=5)
    review: str = ""
    created_at: datetime = Field(default_factory=utcnow)
    reply: str | None = None  # the workshop's public answer
    reply_by_name: str | None = None
    replied_at: datetime | None = None


class RatingCreate(BaseModel):
    stars: int = Field(ge=1, le=5)
    review: str = Field(default="", max_length=1000)


class ComplaintFollowUp(BaseModel):
    note: str
    by_name: str
    at: datetime = Field(default_factory=utcnow)


class FollowUpCreate(BaseModel):
    note: str = Field(min_length=3, max_length=1000)


class ReturnVisitInfo(BaseModel):
    request_id: str
    request_code: str
    preferred_date: str
    time_slot: TimeSlot
    technician_name: str | None = None


class ReturnVisitCreate(BaseModel):
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot
    technician_id: str | None = None
    note: str = Field(default="", max_length=500)


class LiveEta(BaseModel):
    """Technician's last shared position while on the way, plus the Google drive-time estimate."""
    lat: float
    lng: float
    updated_at: datetime
    eta_seconds: int | None = None
    distance_meters: int | None = None
    arrival_at: datetime | None = None
    eta_computed_at: datetime | None = None


class LocationUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0)


WARRANTY_DAYS = 30


class WarrantyClaimInfo(BaseModel):
    request_id: str
    request_code: str
    description: str
    at: datetime = Field(default_factory=utcnow)


class WarrantyClaimCreate(BaseModel):
    description: str = Field(min_length=5, max_length=1000)
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot


TERMS_VERSION = "2026-12-02"  # bump together with frontend TERMS_VERSION when the Syarat & Ketentuan text changes

CancelReason = Literal["fixed_myself", "schedule", "price", "other_service", "wrong_order", "other"]
CANCEL_REASON_LABELS: dict[str, str] = {
    "fixed_myself": "Alat sudah normal / beres sendiri",
    "schedule": "Jadwal tidak cocok",
    "price": "Biaya terlalu mahal",
    "other_service": "Sudah pakai jasa lain",
    "wrong_order": "Salah pesan / data keliru",
    "other": "Alasan lain",
}
CUSTOMER_CANCELLABLE = {"awaiting_payment", "pending", "accepted", "assigned"}  # until the technician departs


class CustomerCancel(BaseModel):
    reason: CancelReason
    note: str = Field(default="", max_length=300)
    # Required only when the visit fee is refundable (paid, technician has not visited yet).
    bank_name: str = Field(default="", max_length=40)
    account_number: str = Field(default="", max_length=30)
    account_name: str = Field(default="", max_length=80)

    @model_validator(mode="after")
    def note_for_other(self) -> "CustomerCancel":
        if self.reason == "other" and len(self.note.strip()) < 3:
            raise ValueError("Tuliskan alasan pembatalan (minimal 3 huruf)")
        return self


class CancelPreview(BaseModel):
    """What happens to the visit fee if the customer cancels now (Syarat & Ketentuan pembatalan)."""
    cancellable: bool
    fee_paid: int  # 0 when no visit fee is held
    outcome: Literal["none", "refund", "forfeit"]
    visited: bool
    refund_amount: int
    admin_fee: int
    admin_fee_percent: int


class CustomerReschedule(BaseModel):
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot


EmailKind = Literal["receipt_visit", "receipt_balance", "proof", "order_confirmation", "balance_reminder", "visit_reminder"]


class EmailLogEntry(BaseModel):
    kind: EmailKind
    to: str
    status: Literal["sent", "failed", "skipped"]
    detail: str = ""
    provider_id: str = ""
    at: datetime


class EmailResend(BaseModel):
    kind: Literal["receipt_visit", "receipt_balance", "proof", "order_confirmation", "balance_reminder", "visit_reminder"]


EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class OwnerReportSettings(BaseModel):
    email: str = Field(pattern=EMAIL_PATTERN, max_length=120)
    enabled: bool = True


class OwnerReportView(OwnerReportSettings):
    last_sent_at: datetime | None = None
    last_status: str = ""  # "sent" | "failed" | ""
    last_detail: str = ""  # report date or failure reason


class ServiceRequest(ServiceRequestCreate):
    id: str = Field(default_factory=lambda: str(uuid4()))
    request_code: str = Field(default_factory=lambda: f"SRV-{uuid4().hex[:6].upper()}")
    category_name: str
    status: RequestStatus = "pending"
    technician_id: str | None = None
    technician_name: str | None = None
    status_history: list[StatusEvent] = Field(default_factory=list)
    after_photo_ids: list[str] = Field(default_factory=list)
    rating: ServiceRating | None = None
    share_token: str | None = None
    complaint_followup: ComplaintFollowUp | None = None
    is_free: bool = False
    is_warranty: bool = False
    parent_request_id: str | None = None
    warranty_until: datetime | None = None  # derived: completion time + 30 days (not stored)
    warranty_claim: WarrantyClaimInfo | None = None
    customer_rescheduled_at: datetime | None = None
    terms_version: str = ""  # TERMS_VERSION the customer agreed to (evidence of consent)
    terms_accepted_at: datetime | None = None
    cancelled_by: Literal["", "customer", "staff"] = ""
    cancel_reason: str = ""  # human label (+ customer note) when the customer cancelled
    signature_photo_id: str | None = None
    signature_skip_reason: str = ""
    return_visit: ReturnVisitInfo | None = None
    presence_confirmed_at: datetime | None = None
    work_note: str = ""
    live_eta: LiveEta | None = None
    wa_log: list["WaLogEntry"] = Field(default_factory=list)
    auto_assigned_score: int | None = None  # set when the system picked the technician
    needs_reassign: str | None = None
    email_log: list[EmailLogEntry] = []  # receipts / proof emailed to the customer
    payment: PaymentInfo | None = None  # None for free visits (return visits, warranty claims) and legacy orders
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    request_id: str
    request_code: str
    status: RequestStatus
    title: str
    message: str
    kind: Literal["status", "reminder", "info", "receipt", "payment_reminder", "promo"] = "status"
    payment_kind: Literal["visit", "balance"] | None = None  # set on receipt / payment-reminder notifications
    promo_code: str | None = None  # set on win-back promo notifications
    read: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class MarkAllRead(BaseModel):
    request_ids: list[str] = Field(max_length=50)


class MarkAllReadResult(BaseModel):
    updated: int


class PhotoUpload(BaseModel):
    id: str
    url: str
    content_type: str
    size: int


class Technician(BaseModel):
    id: str
    name: str
    phone: str
    specialty: str
    active: bool = True
    max_per_slot: int = 3


class StatusUpdate(BaseModel):
    status: RequestStatus
    note: str = Field(default="", max_length=300)
    work_note: str = Field(default="", max_length=1000)
    signature_photo_id: str | None = None
    signature_skip_reason: str = Field(default="", max_length=300)


class AssignTechnician(BaseModel):
    technician_id: str


class DashboardSummary(BaseModel):
    pending: int
    active: int
    completed: int
    cancelled: int
    total: int


MAX_AFTER_PHOTOS = 5
AFTER_PHOTO_STATUSES = {"in_progress", "completed"}


class AfterPhotosUpdate(BaseModel):
    photo_ids: list[str] = Field(max_length=MAX_AFTER_PHOTOS)


class CalendarDay(BaseModel):
    date: str
    today: str
    requests: list[ServiceRequest]


class RescheduleRequest(BaseModel):
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot
    technician_id: str | None = None


class TechnicianRatingSummary(BaseModel):
    technician_id: str
    technician_name: str
    average: float | None
    count: int
    low_count: int


class RatingsOverview(BaseModel):
    average: float | None
    count: int
    low_count: int
    low_open_count: int
    technicians: list[TechnicianRatingSummary]


class ShareLink(BaseModel):
    share_token: str


class SharedResult(BaseModel):
    request_code: str
    category_name: str
    issue: str
    customer_first_name: str
    technician_name: str | None
    completed_at: datetime | None
    before_photo_ids: list[str]
    after_photo_ids: list[str]
    rating: ServiceRating | None


class FeaturedReview(BaseModel):
    """Public 5-star testimonial for the homepage / landing pages (first name only)."""
    customer_first_name: str
    category_id: str
    category_name: str
    issue: str
    technician_name: str | None
    stars: int
    review: str
    created_at: datetime
    reply: str | None = None


class RouteDay(BaseModel):
    date: str
    today: str
    technician_id: str
    technician_name: str
    stops: list[ServiceRequest]
    optimized: bool
    maps_enabled: bool
    distance_meters: int | None = None
    duration_seconds: int | None = None
    legs: list["RouteLeg"] = Field(default_factory=list)


class RouteOrderUpdate(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    technician_id: str | None = None
    request_ids: list[str] = Field(max_length=100)


class RouteOptimize(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    technician_id: str | None = None


class RouteLeg(BaseModel):
    """Drive from the previous stop to `request_id`."""
    request_id: str
    distance_meters: int | None = None
    duration_seconds: int | None = None


class QuickComplete(BaseModel):
    photo_ids: list[str] = Field(min_length=1, max_length=MAX_AFTER_PHOTOS)
    work_note: str = Field(min_length=3, max_length=1000)
    signature_photo_id: str | None = None
    signature_skip_reason: str = Field(default="", max_length=300)


class LiveTechnician(BaseModel):
    request_id: str
    request_code: str
    technician_id: str
    technician_name: str
    customer_name: str
    address: str
    lat: float
    lng: float
    updated_at: datetime
    eta_seconds: int | None = None
    arrival_at: datetime | None = None


class TechnicianDayRecap(BaseModel):
    technician_id: str
    technician_name: str
    active: bool
    total: int
    completed: int
    pending: int
    presence_confirmed: int
    complaints: int
    complaints_open: int


class DailyRecap(BaseModel):
    date: str
    today: str
    total: int
    completed: int
    pending: int
    unassigned: int
    complaints: int
    complaints_open: int
    technicians: list[TechnicianDayRecap]


RouteDay.model_rebuild()


DEFAULT_MAX_PER_SLOT = 3


class SlotAvailability(BaseModel):
    date: str
    technician_name: str | None
    max_per_slot: int | None
    slots: dict[str, bool]  # time_slot -> still bookable for this request's technician


class MapStop(BaseModel):
    request_id: str
    request_code: str
    customer_name: str
    address: str
    status: RequestStatus
    time_slot: TimeSlot
    technician_id: str | None
    technician_name: str | None
    order: int | None
    lat: float | None
    lng: float | None


class MapStops(BaseModel):
    date: str
    geocoding_enabled: bool
    geocoding_message: str
    stops: list[MapStop]


class LeaderboardEntry(BaseModel):
    rank: int
    technician_id: str
    name: str
    specialty: str
    completed: int
    closed: int
    completion_rate: float | None
    on_time_rate: float | None
    avg_rating: float | None
    score: int | None  # 0–100: mean of completion and on-time rate; None until min_jobs closed
    eligible: bool
    is_champion: bool


class Leaderboard(BaseModel):
    month: str  # YYYY-MM
    current_month: str
    min_jobs: int
    champion_id: str | None
    entries: list[LeaderboardEntry]


class LeaveCreate(BaseModel):
    technician_id: str | None = None  # operators pick; technicians always book their own
    start_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    end_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    reason: str = Field(default="Libur", max_length=120)


class TechnicianLeave(BaseModel):
    id: str
    technician_id: str
    technician_name: str
    start_date: str
    end_date: str
    reason: str
    created_by_name: str
    created_at: datetime


class LeaveResult(BaseModel):
    leave: TechnicianLeave
    moved: int  # visits handed to another technician automatically
    flagged: int  # visits returned to the queue as "Perlu teknisi baru"


class TechnicianReview(BaseModel):
    stars: int
    review: str
    customer: str  # first name + initial only, e.g. "Siti R."
    created_at: datetime
    reply: str | None = None


class TechnicianProfile(BaseModel):
    """What a customer sees about the technician on their visit — never the phone number."""
    name: str
    specialty: str
    photo_url: str | None
    avg_rating: float | None
    rating_count: int
    reviews: list[TechnicianReview] = []  # three latest written reviews


class RatingReply(BaseModel):
    reply: str = Field(default="", max_length=1000)  # empty removes the reply


class StaffAlert(BaseModel):
    id: str
    kind: Literal["account_locked"]
    title: str
    message: str
    user_id: str | None
    technician_id: str | None
    role: str | None
    read: bool
    still_locked: bool  # False once the lock expired or someone unlocked it
    created_at: datetime


class StaffAlertList(BaseModel):
    alerts: list[StaffAlert]
    unread: int
    unreplied_reviews: int = 0  # customer reviews with no workshop reply yet


ReplyTone = Literal["positive", "neutral", "negative"]  # 4–5★, 3★, 1–2★


class ReplyTemplate(BaseModel):
    label: str = Field(min_length=2, max_length=40)
    text: str = Field(min_length=5, max_length=1000)
    tone: ReplyTone


class ReplyTemplateSet(BaseModel):
    templates: list[ReplyTemplate] = Field(max_length=30)


class UnconfirmedVisit(BaseModel):
    id: str
    request_code: str
    customer_name: str
    phone: str
    technician_id: str | None
    technician_name: str | None
    time_slot: str
    status: str
    email_reminded: bool  # H-1 reminder email went out
    whatsapp_reminded: bool  # H-1 WhatsApp went out


class UnconfirmedVisits(BaseModel):
    date: str
    total_visits: int  # not-started visits that day
    visits: list[UnconfirmedVisit]  # of those, customer hasn't confirmed presence


class RequestBulkDelete(BaseModel):
    """Super admin: permanently remove sample/simulation orders (and their notifications + photos)."""
    ids: list[str] = Field(min_length=1, max_length=500)


class RequestBulkDeleteResult(BaseModel):
    deleted: int
    photos_deleted: int
