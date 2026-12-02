from lib.auth import ADMIN_ROLES
import re

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_user, require_operator, scope_filter
from datetime import timedelta

from lib.dates import received_window, today_iso
from lib.eta import drive_estimate, needs_recompute
from lib.geocode import DISABLED_MESSAGE, geocode
from lib.db import db
from models.wa import ManualWaMessage, ManualWaResult, WaQuickMessageSet
from lib.service_requests import apply_status, find_request_or_404, normalise_request, notify, verify_signature
from models.service import (
    EmailLogEntry,
    EmailResend,
    ReplyTemplateSet,
    RatingReply,
    ACTIVE_STATUSES,
    AFTER_PHOTO_STATUSES,
    AfterPhotosUpdate,
    MAX_AFTER_PHOTOS,
    DailyRecap,
    LocationUpdate,
    LiveTechnician,
    MapStop,
    MapStops,
    QuickComplete,
    TechnicianDayRecap,
    ComplaintFollowUp,
    FollowUpCreate,
    ReturnVisitCreate,
    ReturnVisitInfo,
    StatusEvent,
    CalendarDay,
    CLOSED_STATUSES,
    RatingsOverview,
    RescheduleRequest,
    TechnicianRatingSummary,
    TIME_SLOT_LABELS,
    STATUS_LABELS,
    AssignTechnician,
    DashboardSummary,
    ServiceRequest,
    StatusUpdate,
    Technician,
    utcnow,
)

router = APIRouter(prefix="/technician", tags=["technician"], dependencies=[Depends(get_current_user)])
Operator = Depends(require_operator)
FIELD_STATUSES = {"on_the_way", "in_progress", "completed"}


async def active_technician_or_error(technician_id: str) -> dict:
    technician = await db.technicians.find_one({"id": technician_id})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    if technician.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Teknisi ini sudah nonaktif")
    return technician


async def not_on_leave_or_error(technician: dict, date: str) -> None:
    from lib.leaves import leave_on

    leave = await leave_on(technician["id"], date)
    if leave:
        raise HTTPException(status_code=400, detail=f"{technician['name']} sedang {leave['reason'].lower()} ({leave['start_date']} s/d {leave['end_date']})")


async def find_scoped_or_404(request_id: str, user: dict) -> ServiceRequest:
    """Technicians may only open requests assigned to them; others look like they don't exist."""
    current = await find_request_or_404(request_id)
    if user["role"] not in ADMIN_ROLES and current.technician_id != user.get("technician_id"):
        raise HTTPException(status_code=404, detail="Permintaan servis tidak ditemukan")
    return current


@router.get("/summary", response_model=DashboardSummary)
async def get_summary(user: dict = Depends(get_current_user)) -> DashboardSummary:
    collection = db.service_requests
    scope = scope_filter(user)
    return DashboardSummary(
        pending=await collection.count_documents({**scope, "status": "pending"}),
        active=await collection.count_documents({**scope, "status": {"$in": ACTIVE_STATUSES}}),
        completed=await collection.count_documents({**scope, "status": "completed"}),
        cancelled=await collection.count_documents({**scope, "status": "cancelled"}),
        total=await collection.count_documents(scope),
    )


@router.put("/requests/{request_id}/rating-reply", response_model=ServiceRequest)
async def reply_to_rating(request_id: str, payload: RatingReply, user: dict = Depends(require_operator)) -> ServiceRequest:
    """Public answer to a customer's review; shown to the customer and on the technician card. Empty text removes it."""
    current = await find_request_or_404(request_id)
    if current.rating is None:
        raise HTTPException(status_code=400, detail="Pesanan ini belum punya ulasan")
    text = payload.reply.strip()
    first_reply = not current.rating.reply
    fields = {"rating.reply": text or None, "rating.reply_by_name": user["name"] if text else None, "rating.replied_at": utcnow() if text else None}
    await db.service_requests.update_one({"id": request_id}, {"$set": fields})
    updated = await find_request_or_404(request_id)
    if text and first_reply:
        await notify(updated, "Ulasan Anda dibalas", f"ServisRumah membalas ulasan Anda untuk {updated.request_code}: “{text[:120]}”")
    return updated


@router.post("/requests/{request_id}/send-email", response_model=EmailLogEntry, dependencies=[Operator])
async def resend_customer_email(request_id: str, payload: EmailResend) -> EmailLogEntry:
    """Operator re-sends a receipt or the service proof to the email the customer gave when ordering."""
    from lib.email import send_customer_document

    current = await find_request_or_404(request_id)
    if not current.email:
        raise HTTPException(status_code=400, detail="Pelanggan tidak mengisi email saat memesan")
    if payload.kind == "balance_reminder" and not (current.status == "completed" and current.payment and (current.payment.balance_due or 0) > 0
                                                   and (current.payment.balance is None or current.payment.balance.status != "paid")):
        raise HTTPException(status_code=400, detail="Tidak ada sisa tagihan yang perlu diingatkan")
    if payload.kind == "visit_reminder" and current.status not in ("pending", "accepted", "assigned"):
        raise HTTPException(status_code=400, detail="Pengingat jadwal hanya untuk kunjungan yang belum dimulai")
    if payload.kind == "proof" and current.status != "completed":
        raise HTTPException(status_code=400, detail="Bukti servis tersedia setelah servis selesai")
    if payload.kind in ("receipt_visit", "receipt_balance"):
        invoice = getattr(current.payment, "visit" if payload.kind == "receipt_visit" else "balance") if current.payment else None
        if invoice is None or invoice.status != "paid":
            raise HTTPException(status_code=400, detail="Kuitansi tersedia setelah pembayaran lunas")
    entry = await send_customer_document(request_id, payload.kind)
    if entry.status == "failed":
        raise HTTPException(status_code=502, detail=f"Email gagal terkirim: {entry.detail}")
    return entry


@router.get("/reply-templates", response_model=ReplyTemplateSet, dependencies=[Operator])
async def reply_templates() -> ReplyTemplateSet:
    from lib.reply_templates import get_reply_templates

    return ReplyTemplateSet(templates=await get_reply_templates())


@router.get("/ratings", response_model=RatingsOverview, dependencies=[Operator])
async def get_ratings_overview() -> RatingsOverview:
    rows = await db.service_requests.aggregate([
        {"$match": {"rating.stars": {"$gte": 1}}},
        {"$group": {
            "_id": "$technician_id",
            "name": {"$first": "$technician_name"},
            "sum": {"$sum": "$rating.stars"},
            "count": {"$sum": 1},
            "low": {"$sum": {"$cond": [{"$lte": ["$rating.stars", 2]}, 1, 0]}},
            "low_open": {"$sum": {"$cond": [
                {"$and": [{"$lte": ["$rating.stars", 2]}, {"$not": [{"$ifNull": ["$complaint_followup", False]}]}]}, 1, 0,
            ]}},
        }},
    ]).to_list(200)
    by_id = {row["_id"]: row for row in rows}
    roster = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(100)
    technicians = []
    for technician in roster:
        row = by_id.get(technician["id"], {})
        count = row.get("count", 0)
        technicians.append(TechnicianRatingSummary(
            technician_id=technician["id"],
            technician_name=technician["name"],
            average=round(row["sum"] / count, 2) if count else None,
            count=count,
            low_count=row.get("low", 0),
        ))
    total = sum(row["count"] for row in rows)
    return RatingsOverview(
        average=round(sum(row["sum"] for row in rows) / total, 2) if total else None,
        count=total,
        low_count=sum(row["low"] for row in rows),
        low_open_count=sum(row["low_open"] for row in rows),
        technicians=technicians,
    )


@router.get("/technicians", response_model=list[Technician])
async def get_technicians() -> list[Technician]:
    documents = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(100)
    return [Technician(**document) for document in documents]


@router.get("/requests", response_model=list[ServiceRequest])
async def get_requests(
    status: str | None = Query(default=None),
    q: str = Query(default="", max_length=100),
    rating: str | None = Query(default=None, pattern="^(low|unreplied)$"),
    payment: str | None = Query(default=None, pattern="^unpaid$"),
    period: str | None = Query(default=None, pattern="^(today|yesterday|week|month|range)$"),
    date_from: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    date_to: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    user: dict = Depends(get_current_user),
) -> list[ServiceRequest]:
    query: dict = scope_filter(user)
    if period:
        window = received_window(period, date_from, date_to)
        if window is None:
            raise HTTPException(status_code=422, detail="Rentang tanggal tidak valid")
        query["created_at"] = {"$gte": window[0], "$lt": window[1]}
    if payment == "unpaid":
        # "Belum lunas": estimate approved, a remaining balance exists, and it has not been paid yet.
        query["payment.balance_due"] = {"$gt": 0}
        query["payment.balance.status"] = {"$ne": "paid"}
    if rating == "low":
        query["rating.stars"] = {"$lte": 2}
    elif rating == "unreplied":
        query["rating"] = {"$ne": None}
        query["rating.reply"] = {"$in": [None, ""]}
    term = q.strip()
    if term:
        pattern = {"$regex": re.escape(term), "$options": "i"}
        digits = re.sub(r"\D", "", term)
        clauses: list[dict] = [{field: pattern} for field in ("request_code", "customer_name", "phone", "email", "category_name")]
        if len(digits) >= 3 and digits != term:
            clauses.append({"phone": {"$regex": re.escape(digits)}})
        query["$or"] = clauses
    if status:
        if status not in STATUS_LABELS:
            raise HTTPException(status_code=400, detail="Status tidak dikenal")
        query["status"] = status
    elif payment == "unpaid":
        query["status"] = {"$nin": ["awaiting_payment", "cancelled"]}
    else:
        query["status"] = {"$ne": "awaiting_payment"}
    documents = await db.service_requests.find(query).sort("created_at", -1).to_list(200)
    return [normalise_request(document) for document in documents]


@router.get("/calendar", response_model=CalendarDay)
async def get_calendar(
    date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    user: dict = Depends(get_current_user),
) -> CalendarDay:
    today = today_iso("Asia/Jakarta")
    day = date or today
    documents = (
        await db.service_requests.find({**scope_filter(user), "preferred_date": day, "status": {"$nin": ["cancelled", "awaiting_payment"]}})
        .sort("created_at", 1)
        .to_list(500)
    )
    return CalendarDay(date=day, today=today, requests=[normalise_request(document) for document in documents])


@router.get("/requests/{request_id}", response_model=ServiceRequest)
async def get_request(request_id: str, user: dict = Depends(get_current_user)) -> ServiceRequest:
    return await find_scoped_or_404(request_id, user)


@router.post("/requests/{request_id}/accept", response_model=ServiceRequest, dependencies=[Operator])
async def accept_request(request_id: str) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if current.status != "pending":
        raise HTTPException(status_code=400, detail="Hanya permintaan baru yang bisa diterima")
    return await apply_status(current, "accepted", note="Permintaan diterima operator")


@router.post("/requests/{request_id}/assign", response_model=ServiceRequest, dependencies=[Operator])
async def assign_technician(request_id: str, payload: AssignTechnician) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    technician = await active_technician_or_error(payload.technician_id)
    await not_on_leave_or_error(technician, current.preferred_date)
    if current.technician_id == technician["id"] and current.status == "assigned":
        raise HTTPException(status_code=400, detail="Teknisi ini sudah ditugaskan")
    return await apply_status(
        current,
        "assigned",
        note=f"Ditugaskan ke {technician['name']}",
        extra={"technician_id": technician["id"], "technician_name": technician["name"]},
    )


@router.post("/requests/{request_id}/status", response_model=ServiceRequest)
async def update_status(request_id: str, payload: StatusUpdate, user: dict = Depends(get_current_user)) -> ServiceRequest:
    current = await find_scoped_or_404(request_id, user)
    if user["role"] not in ADMIN_ROLES and payload.status not in FIELD_STATUSES:
        raise HTTPException(status_code=403, detail="Teknisi hanya bisa memperbarui status perjalanan, pengerjaan, dan selesai")
    if payload.status == "pending":
        raise HTTPException(status_code=400, detail="Status tidak bisa dikembalikan ke menunggu konfirmasi")
    if payload.status == current.status:
        raise HTTPException(status_code=400, detail="Status sudah sama")
    if payload.status in {"assigned", "on_the_way", "in_progress"} and not current.technician_id:
        raise HTTPException(status_code=400, detail="Tetapkan teknisi terlebih dahulu")
    work_note = payload.work_note.strip()
    extra = None
    if payload.status == "completed":
        if user["role"] not in ADMIN_ROLES and len(work_note) < 3:
            raise HTTPException(status_code=400, detail="Tulis catatan pengerjaan singkat sebelum menyelesaikan")
        extra = await verify_signature(user, payload.signature_photo_id, payload.signature_skip_reason)
        if work_note:
            extra["work_note"] = work_note
    return await apply_status(current, payload.status, note=payload.note, extra=extra)


@router.put("/requests/{request_id}/after-photos", response_model=ServiceRequest)
async def set_after_photos(
    request_id: str, payload: AfterPhotosUpdate, user: dict = Depends(get_current_user)
) -> ServiceRequest:
    current = await find_scoped_or_404(request_id, user)
    if current.status not in AFTER_PHOTO_STATUSES:
        raise HTTPException(status_code=400, detail="Foto sesudah bisa diunggah saat pengerjaan dimulai atau setelah selesai")
    photo_ids = list(dict.fromkeys(payload.photo_ids))
    if photo_ids and await db.photos.count_documents({"id": {"$in": photo_ids}}) != len(photo_ids):
        raise HTTPException(status_code=400, detail="Sebagian foto tidak ditemukan, silakan unggah ulang")
    await db.service_requests.update_one({"id": request_id}, {"$set": {"after_photo_ids": photo_ids}})
    return await find_request_or_404(request_id)


def _human_date(iso: str) -> str:
    months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
    year, month, day = iso.split("-")
    return f"{int(day)} {months[int(month) - 1]} {year}"


@router.post("/requests/{request_id}/reschedule", response_model=ServiceRequest, dependencies=[Operator])
async def reschedule_request(request_id: str, payload: RescheduleRequest) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if current.status in CLOSED_STATUSES:
        raise HTTPException(status_code=400, detail="Permintaan ini sudah ditutup")
    technician = None
    if payload.technician_id:
        technician = await active_technician_or_error(payload.technician_id)
        await not_on_leave_or_error(technician, payload.preferred_date)
    schedule_changed = (payload.preferred_date, payload.time_slot) != (current.preferred_date, current.time_slot)
    tech_changed = technician is not None and technician["id"] != current.technician_id
    if not schedule_changed and not tech_changed:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan jadwal")

    if schedule_changed:
        await db.service_requests.update_one(
            {"id": request_id},
            {"$set": {"preferred_date": payload.preferred_date, "time_slot": payload.time_slot, "presence_confirmed_at": None, "departure_reminded_at": None, "updated_at": utcnow()}},
        )
        current = await find_request_or_404(request_id)
        await notify(
            current,
            "Jadwal kunjungan diubah",
            f"Kunjungan {current.request_code} dipindah ke {_human_date(payload.preferred_date)}, {TIME_SLOT_LABELS[payload.time_slot]}.",
        )
        if not tech_changed:
            from lib.push import push_technician

            push_technician(current.technician_id, f"Jadwal diubah {current.request_code}",
                            f"Kunjungan dipindah ke {_human_date(payload.preferred_date)}, {TIME_SLOT_LABELS[payload.time_slot]}.", f"job-{current.id}")
            from lib.wa_notify import spawn_technician

            spawn_technician(current.technician_id, "tech_schedule_changed", current.id)
    if tech_changed and technician is not None:
        extra = {"technician_id": technician["id"], "technician_name": technician["name"]}
        if current.status in {"pending", "accepted"}:
            return await apply_status(current, "assigned", note=f"Ditugaskan ke {technician['name']}", extra=extra)
        await db.service_requests.update_one({"id": request_id}, {"$set": {**extra, "updated_at": utcnow()}})
        current = await find_request_or_404(request_id)
        await notify(current, "Teknisi diganti", f"{technician['name']} kini menangani permintaan {current.request_code}.")
        from lib.push import push_technician

        push_technician(technician["id"], f"Pekerjaan baru {current.request_code}",
                        f"{current.category_name} · {_human_date(current.preferred_date)}, {TIME_SLOT_LABELS[current.time_slot]}.", f"job-{current.id}")
        from lib.wa_notify import spawn_customer, spawn_technician

        spawn_customer(current.id, "technician_assigned")
        spawn_technician(technician["id"], "tech_new_job", current.id)
    current = await find_request_or_404(request_id)
    if schedule_changed and current.technician_id:
        from lib.leaves import leave_on
        from lib.reassign import reassign, resolve_overflow

        if await leave_on(current.technician_id, current.preferred_date):
            await reassign(current.id, f"{current.technician_name} libur di tanggal baru")
        else:
            await resolve_overflow(current.technician_id, current.preferred_date, current.time_slot)
    return await find_request_or_404(request_id)


@router.post("/requests/{request_id}/follow-up", response_model=ServiceRequest)
async def follow_up_complaint(request_id: str, payload: FollowUpCreate, user: dict = Depends(require_operator)) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if current.rating is None or current.rating.stars > 2:
        raise HTTPException(status_code=400, detail="Tindak lanjut hanya untuk ulasan rating 1–2 bintang")
    if current.complaint_followup is not None:
        raise HTTPException(status_code=409, detail="Keluhan ini sudah ditindaklanjuti")
    followup = ComplaintFollowUp(note=payload.note.strip(), by_name=user["name"])
    await db.service_requests.update_one({"id": request_id}, {"$set": {"complaint_followup": followup.model_dump()}})
    return await find_request_or_404(request_id)


@router.post("/requests/{request_id}/return-visit", response_model=ServiceRequest)
async def schedule_return_visit(request_id: str, payload: ReturnVisitCreate, user: dict = Depends(require_operator)) -> ServiceRequest:
    """Free follow-up visit for a 1–2 star complaint: a new linked request the customer can track."""
    current = await find_request_or_404(request_id)
    if current.rating is None or current.rating.stars > 2:
        raise HTTPException(status_code=400, detail="Kunjungan ulang gratis hanya untuk keluhan rating 1–2 bintang")
    if current.return_visit is not None:
        raise HTTPException(status_code=409, detail="Kunjungan ulang sudah dijadwalkan")
    technician = await active_technician_or_error(payload.technician_id) if payload.technician_id else None

    status = "assigned" if technician else "accepted"
    history = [StatusEvent(status="pending", label=STATUS_LABELS["pending"], note=f"Kunjungan ulang gratis untuk {current.request_code}")]
    history.append(StatusEvent(status="accepted", label=STATUS_LABELS["accepted"], note=f"Dijadwalkan oleh {user['name']}"))
    if technician:
        history.append(StatusEvent(status="assigned", label=STATUS_LABELS["assigned"], note=f"Ditugaskan ke {technician['name']}"))
    notes = f"Kunjungan ulang gratis atas keluhan {current.request_code}." + (f" {payload.note.strip()}" if payload.note.strip() else "")
    revisit = ServiceRequest(
        customer_name=current.customer_name,
        phone=current.phone,
        category_id=current.category_id,
        category_name=current.category_name,
        issue=f"Kunjungan ulang · {current.issue}"[:120],
        address=current.address,
        preferred_date=payload.preferred_date,
        time_slot=payload.time_slot,
        notes=notes[:1000],
        photo_ids=current.after_photo_ids or current.photo_ids,
        status=status,
        technician_id=technician["id"] if technician else None,
        technician_name=technician["name"] if technician else None,
        status_history=history,
        is_free=True,
        parent_request_id=current.id,
    )
    await db.service_requests.insert_one(revisit.model_dump())
    info = ReturnVisitInfo(
        request_id=revisit.id,
        request_code=revisit.request_code,
        preferred_date=revisit.preferred_date,
        time_slot=revisit.time_slot,
        technician_name=revisit.technician_name,
    )
    await db.service_requests.update_one({"id": current.id}, {"$set": {"return_visit": info.model_dump()}})
    await notify(
        current,
        "Kunjungan ulang gratis dijadwalkan",
        f"Kami mohon maaf. Kunjungan ulang gratis {revisit.request_code} dijadwalkan {_human_date(revisit.preferred_date)}, "
        f"{TIME_SLOT_LABELS[revisit.time_slot]}{f' bersama {revisit.technician_name}' if revisit.technician_name else ''}.",
    )
    return await find_request_or_404(request_id)


@router.post("/requests/{request_id}/quick-complete", response_model=ServiceRequest)
async def quick_complete(request_id: str, payload: QuickComplete, user: dict = Depends(get_current_user)) -> ServiceRequest:
    """One tap from the route sheet: attach the after photo(s) and close the visit."""
    current = await find_scoped_or_404(request_id, user)
    if current.status not in {"assigned", "on_the_way", "in_progress"}:
        raise HTTPException(status_code=400, detail="Hanya kunjungan yang sedang berjalan yang bisa diselesaikan")
    photo_ids = list(dict.fromkeys(payload.photo_ids))
    if await db.photos.count_documents({"id": {"$in": photo_ids}}) != len(photo_ids):
        raise HTTPException(status_code=400, detail="Foto sesudah tidak ditemukan, silakan unggah ulang")
    merged = list(dict.fromkeys(current.after_photo_ids + photo_ids))
    if len(merged) > MAX_AFTER_PHOTOS:
        raise HTTPException(status_code=400, detail=f"Maksimal {MAX_AFTER_PHOTOS} foto sesudah")
    signature = await verify_signature(user, payload.signature_photo_id, payload.signature_skip_reason)
    await db.service_requests.update_one({"id": request_id}, {"$set": {"after_photo_ids": merged}})
    return await apply_status(
        current,
        "completed",
        note=f"Diselesaikan dari rute oleh {user['name']} · {len(photo_ids)} foto hasil",
        extra={"work_note": payload.work_note.strip(), **signature},
    )


@router.get("/live-map", response_model=list[LiveTechnician], dependencies=[Operator])
async def live_map() -> list[LiveTechnician]:
    """Technicians currently on the way with a shared position (operator map)."""
    documents = await db.service_requests.find({"status": "on_the_way", "live_eta.lat": {"$exists": True}}).to_list(200)
    items = []
    for document in documents:
        request = normalise_request(document)
        live = request.live_eta
        if live is None or not request.technician_id:
            continue
        items.append(LiveTechnician(
            request_id=request.id,
            request_code=request.request_code,
            technician_id=request.technician_id,
            technician_name=request.technician_name or "Teknisi",
            customer_name=request.customer_name,
            address=request.address,
            lat=live.lat,
            lng=live.lng,
            updated_at=live.updated_at,
            eta_seconds=live.eta_seconds,
            arrival_at=live.arrival_at,
        ))
    return items


@router.post("/requests/{request_id}/location", response_model=ServiceRequest)
async def share_location(request_id: str, payload: LocationUpdate, user: dict = Depends(get_current_user)) -> ServiceRequest:
    """Called every ~30 s by the technician's phone while on the way; ETA refreshed at most once a minute."""
    current = await find_scoped_or_404(request_id, user)
    if current.status != "on_the_way":
        raise HTTPException(status_code=400, detail="Lokasi hanya dibagikan saat dalam perjalanan")
    document = await db.service_requests.find_one({"id": request_id}, {"live_eta": 1})
    previous = (document or {}).get("live_eta") or {}
    now = utcnow()
    live = {**previous, "lat": payload.lat, "lng": payload.lng, "updated_at": now}
    if needs_recompute(previous):
        estimate = await drive_estimate(payload.lat, payload.lng, current.address, current.customer_location)
        live["eta_computed_at"] = now
        if estimate is None:
            live.update(eta_seconds=None, distance_meters=None, arrival_at=None)
        else:
            seconds, meters = estimate
            live.update(eta_seconds=seconds, distance_meters=meters, arrival_at=now + timedelta(seconds=seconds))
    await db.service_requests.update_one({"id": request_id, "status": "on_the_way"}, {"$set": {"live_eta": live}})
    return await find_request_or_404(request_id)


@router.get("/daily-recap", response_model=DailyRecap, dependencies=[Operator])
async def daily_recap(date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")) -> DailyRecap:
    """Per-technician tally for one visit date: done, still pending, confirmed presence, complaints."""
    today = today_iso("Asia/Jakarta")
    day = date or today
    documents = await db.service_requests.find({"preferred_date": day, "status": {"$ne": "cancelled"}}).to_list(1000)
    roster = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(200)

    def tally(items: list[dict]) -> dict:
        low = [item for item in items if (item.get("rating") or {}).get("stars", 5) <= 2]
        return {
            "total": len(items),
            "completed": sum(item["status"] == "completed" for item in items),
            "pending": sum(item["status"] != "completed" for item in items),
            "presence_confirmed": sum(bool(item.get("presence_confirmed_at")) for item in items),
            "complaints": len(low),
            "complaints_open": sum(not item.get("complaint_followup") for item in low),
        }

    technicians = []
    for tech in roster:
        mine = [item for item in documents if item.get("technician_id") == tech["id"]]
        if mine or tech.get("active", True):
            technicians.append(
                TechnicianDayRecap(technician_id=tech["id"], technician_name=tech["name"], active=tech.get("active", True), **tally(mine))
            )
    overall = tally(documents)
    overall.pop("presence_confirmed")
    return DailyRecap(
        date=day,
        today=today,
        unassigned=sum(not item.get("technician_id") for item in documents),
        technicians=technicians,
        **overall,
    )


@router.get("/map-stops", response_model=MapStops, dependencies=[Operator])
async def map_stops(date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")) -> MapStops:
    """The day's visit addresses (geocoded + cached) with each technician's saved route order."""
    day = date or today_iso("Asia/Jakarta")
    documents = await db.service_requests.find({"preferred_date": day, "status": {"$ne": "cancelled"}}).to_list(300)
    orders = await db.route_orders.find({"date": day}).to_list(200)
    position = {rid: index for order in orders for index, rid in enumerate(order.get("request_ids", []))}
    slot_rank = {"pagi": 0, "siang": 1, "sore": 2}
    documents.sort(key=lambda doc: (doc.get("technician_id") or "~", position.get(doc["id"], 100 + slot_rank[doc["time_slot"]])))

    stops: list[MapStop] = []
    statuses: set[str] = set()
    counters: dict[str, int] = {}
    for document in documents:
        shared = document.get("customer_location")
        lat, lng, status = (shared["lat"], shared["lng"], "OK") if shared else await geocode(document["address"])
        statuses.add(status)
        tech = document.get("technician_id")
        order = None
        if tech:
            counters[tech] = counters.get(tech, 0) + 1
            order = counters[tech]
        stops.append(MapStop(
            request_id=document["id"], request_code=document["request_code"], customer_name=document["customer_name"],
            address=document["address"], status=document["status"], time_slot=document["time_slot"],
            technician_id=tech, technician_name=document.get("technician_name"), order=order, lat=lat, lng=lng,
        ))
    if "NO_KEY" in statuses:
        enabled, message = False, "Kunci Google Maps belum dipasang, alamat belum bisa ditampilkan di peta."
    elif "DENIED" in statuses and "OK" not in statuses:
        enabled, message = False, DISABLED_MESSAGE
    else:
        missing = sum(stop.lat is None for stop in stops)
        enabled, message = True, (f"{missing} alamat belum ditemukan di peta." if missing else "")
    return MapStops(date=day, geocoding_enabled=enabled, geocoding_message=message, stops=stops)


@router.post("/requests/{request_id}/whatsapp", response_model=ManualWaResult)
async def send_manual_whatsapp(request_id: str, payload: ManualWaMessage, user: dict = Depends(get_current_user)) -> ManualWaResult:
    """Quick custom WhatsApp to the customer through the provider gateway (operators, super admin, assigned technician)."""
    from datetime import datetime, timezone

    from lib import wa_gateway

    current = await find_scoped_or_404(request_id, user)
    config = await wa_gateway.get_config()
    if not wa_gateway.is_ready(config):
        raise HTTPException(status_code=400, detail="WhatsApp otomatis belum aktif. Super admin perlu menghubungkan penyedia di tab Operator, atau pakai tombol Buka di WhatsApp.")
    ok, detail = await wa_gateway.send(current.phone, payload.text.strip(), config)
    sender = (user.get("name") or user.get("email") or "staf").split(" ")[0]
    note = f"oleh {sender}" + (f" — {detail}" if detail else "")
    now = datetime.now(timezone.utc)
    await db.service_requests.update_one({"id": current.id}, {"$push": {"wa_log": {"$each": [
        {"kind": "manual", "status": "sent" if ok else "failed", "detail": note, "message_id": None, "at": now}], "$slice": -30}}})
    await db.wa_outbox.insert_one({"event": "manual", "to": wa_gateway.mask(current.phone), "phone_digits": wa_gateway.digits(current.phone), "status": "sent" if ok else "failed",
                                   "detail": note, "request_code": current.request_code, "at": now})
    return ManualWaResult(ok=ok, detail="Pesan terkirim ke pelanggan" if ok else (detail or "Gagal mengirim"))


@router.get("/wa-quick-messages", response_model=WaQuickMessageSet)
async def staff_quick_messages(_: dict = Depends(get_current_user)) -> WaQuickMessageSet:
    from lib.wa_notify import quick_messages

    return WaQuickMessageSet(items=await quick_messages())
