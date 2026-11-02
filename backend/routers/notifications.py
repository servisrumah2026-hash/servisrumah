from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query

from lib.db import db
from lib.promos import ensure_winback_promos
from lib.service_requests import normalise_notification, normalise_request, notify
from models.service import CLOSED_STATUSES, TIME_SLOT_LABELS, MarkAllRead, MarkAllReadResult, Notification
from routers.services import parse_ids

router = APIRouter(prefix="/notifications", tags=["notifications"])

REMINDER_HOUR = 18  # WIB: reminders for tomorrow's visits appear from 18.00 the evening before
JAKARTA = ZoneInfo("Asia/Jakarta")


async def ensure_visit_reminders(ids: list[str], now: datetime | None = None) -> None:
    """Lazily create the evening-before reminder the first time the customer's app checks in.

    A visit dated tomorrow gets it from 18.00 WIB; a visit dated today still gets one if the
    customer only opens the app that morning. `reminder_for` makes it once per scheduled date,
    so a rescheduled visit is reminded again for its new date.
    """
    local = (now or datetime.now(JAKARTA)).astimezone(JAKARTA)
    today = local.strftime("%Y-%m-%d")
    tomorrow = (local + timedelta(days=1)).strftime("%Y-%m-%d")
    dates = [today, tomorrow] if local.hour >= REMINDER_HOUR else [today]
    documents = await db.service_requests.find(
        {"id": {"$in": ids}, "preferred_date": {"$in": dates}, "status": {"$nin": sorted(CLOSED_STATUSES)}}
    ).to_list(50)
    for document in documents:
        claimed = await db.service_requests.update_one(
            {"id": document["id"], "reminder_for": {"$ne": document["preferred_date"]}},
            {"$set": {"reminder_for": document["preferred_date"]}},
        )
        if claimed.modified_count == 0:
            continue
        request = normalise_request(document)
        when = "besok" if request.preferred_date == tomorrow else "hari ini"
        who = f" {request.technician_name} akan datang" if request.technician_name else " Teknisi kami akan datang"
        await notify(
            request,
            f"Pengingat: kunjungan {when}",
            f"{request.category_name} · {request.request_code}:{who} {when}, {TIME_SLOT_LABELS[request.time_slot]}. Mohon pastikan ada orang di rumah.",
            kind="reminder",
        )


BALANCE_REMINDER_EVERY = timedelta(hours=24)


async def ensure_balance_reminders(ids: list[str], now: datetime | None = None) -> None:
    """Completed visits with an unpaid balance get an in-app reminder, repeated at most once a day."""
    moment = now or datetime.now(JAKARTA)
    cutoff = moment - BALANCE_REMINDER_EVERY
    documents = await db.service_requests.find({
        "id": {"$in": ids}, "status": "completed", "payment.balance_due": {"$gt": 0}, "payment.balance.status": {"$ne": "paid"},
        "$or": [{"balance_reminded_at": None}, {"balance_reminded_at": {"$exists": False}}, {"balance_reminded_at": {"$lt": cutoff}}],
    }).to_list(50)
    for document in documents:
        claimed = await db.service_requests.update_one(
            {"id": document["id"], "$or": [{"balance_reminded_at": None}, {"balance_reminded_at": {"$exists": False}}, {"balance_reminded_at": {"$lt": cutoff}}]},
            {"$set": {"balance_reminded_at": moment}},
        )
        if claimed.modified_count == 0:
            continue
        request = normalise_request(document)
        due = "Rp " + f"{request.payment.balance_due:,}".replace(",", ".")
        await notify(request, "Pengingat pelunasan",
                     f"Servis {request.category_name} {request.request_code} sudah selesai. Sisa tagihan {due} belum dibayar — bayar sekarang lewat QRIS, e-wallet, atau transfer bank.",
                     kind="payment_reminder", payment_kind="balance")


@router.get("", response_model=list[Notification])
async def get_notifications(request_ids: str = Query(default="")) -> list[Notification]:
    ids = parse_ids(request_ids)
    if not ids:
        return []
    await ensure_visit_reminders(ids)
    await ensure_balance_reminders(ids)
    await ensure_winback_promos(ids)
    documents = await db.notifications.find({"request_id": {"$in": ids}}).sort("created_at", -1).to_list(100)
    return [normalise_notification(document) for document in documents]


@router.post("/read-all", response_model=MarkAllReadResult)
async def mark_all_read(payload: MarkAllRead) -> MarkAllReadResult:
    if not payload.request_ids:
        return MarkAllReadResult(updated=0)
    result = await db.notifications.update_many(
        {"request_id": {"$in": payload.request_ids}, "read": False}, {"$set": {"read": True}}
    )
    return MarkAllReadResult(updated=result.modified_count)


@router.post("/{notification_id}/read", response_model=Notification)
async def mark_read(notification_id: str) -> Notification:
    document = await db.notifications.find_one_and_update(
        {"id": notification_id}, {"$set": {"read": True}}, return_document=True
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Notifikasi tidak ditemukan")
    return normalise_notification(document)
