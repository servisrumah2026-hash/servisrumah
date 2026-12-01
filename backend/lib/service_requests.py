"""Shared service-request helpers: datetime normalisation and status changes that notify the customer."""

from lib.auth import ADMIN_ROLES

from datetime import timedelta, timezone

from fastapi import HTTPException

from lib.db import db
from models.service import (
    WARRANTY_DAYS,
    CLOSED_STATUSES,
    STATUS_LABELS,
    TIME_SLOT_LABELS,
    Notification,
    ServiceRequest,
    StatusEvent,
    utcnow,
)

NOTIFICATION_COPY: dict[str, tuple[str, str]] = {
    "pending": ("Pembayaran diterima", "Biaya kunjungan {code} sudah kami terima. Pesanan masuk antrean dan segera dikonfirmasi."),
    "accepted": ("Permintaan dikonfirmasi", "Permintaan {code} sudah dikonfirmasi. Kami sedang menyiapkan teknisi."),
    "assigned": ("Teknisi ditugaskan", "{tech} akan menangani permintaan {code}."),
    "on_the_way": ("Teknisi dalam perjalanan", "{tech} sedang menuju alamat Anda."),
    "in_progress": ("Pengerjaan dimulai", "Teknisi mulai memperbaiki {category} Anda."),
    "completed": ("Servis selesai", "Permintaan {code} telah selesai. Terima kasih telah memakai ServisRumah!"),
    "cancelled": ("Permintaan dibatalkan", "Permintaan {code} dibatalkan. Hubungi kami jika masih butuh bantuan."),
}


def _aware(value):
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def normalise_request(document: dict) -> ServiceRequest:
    document = dict(document)
    for field in ("created_at", "updated_at"):
        if field in document:
            document[field] = _aware(document[field])
    if document.get("payment"):
        payment = dict(document["payment"])
        for kind in ("visit", "balance"):
            if payment.get(kind):
                payment[kind] = {**payment[kind], **{key: _aware(payment[kind].get(key)) for key in ("created_at", "expires_at", "paid_at")}}
        if payment.get("refund"):  # noqa: SIM102
            payment["refund"] = {**payment["refund"], "at": _aware(payment["refund"].get("at"))}
        if payment.get("estimate"):
            payment["estimate"] = {**payment["estimate"], **{key: _aware(payment["estimate"].get(key)) for key in ("sent_at", "decided_at")}}
        document["payment"] = payment
    document["wa_log"] = [{**entry, "at": _aware(entry.get("at"))} for entry in document.get("wa_log") or []]
    document["status_history"] = [
        {**event, "at": _aware(event.get("at"))} for event in document.get("status_history", [])
    ]
    if document.get("warranty_claim"):
        document["warranty_claim"] = {**document["warranty_claim"], "at": _aware(document["warranty_claim"].get("at"))}
    if document.get("status") == "completed":
        done = [event for event in document.get("status_history", []) if event.get("status") == "completed"]
        if done:
            document["warranty_until"] = _aware(done[-1]["at"]) + timedelta(days=WARRANTY_DAYS)
    for field in ("presence_confirmed_at", "customer_rescheduled_at"):
        if document.get(field):
            document[field] = _aware(document[field])
    if document.get("live_eta"):
        document["live_eta"] = {
            **document["live_eta"],
            **{key: _aware(document["live_eta"].get(key)) for key in ("updated_at", "arrival_at", "eta_computed_at")},
        }
    if document.get("complaint_followup"):
        document["complaint_followup"] = {**document["complaint_followup"], "at": _aware(document["complaint_followup"].get("at"))}
    if document.get("rating"):
        document["rating"] = {**document["rating"], "created_at": _aware(document["rating"].get("created_at"))}
    return ServiceRequest(**document)


def normalise_notification(document: dict) -> Notification:
    document = dict(document)
    document["created_at"] = _aware(document.get("created_at"))
    return Notification(**document)


async def find_request_or_404(request_id: str) -> ServiceRequest:
    document = await db.service_requests.find_one({"id": request_id})
    if document is None:
        raise HTTPException(status_code=404, detail="Permintaan servis tidak ditemukan")
    return normalise_request(document)


async def apply_status(
    current: ServiceRequest,
    status: str,
    note: str = "",
    extra: dict | None = None,
) -> ServiceRequest:
    if current.status in CLOSED_STATUSES:
        raise HTTPException(status_code=400, detail="Permintaan ini sudah ditutup")
    if current.status == "awaiting_payment" and status not in {"pending", "cancelled"}:
        raise HTTPException(status_code=400, detail="Pesanan masih menunggu pembayaran biaya kunjungan")
    payment = current.payment
    if status == "completed" and payment is not None and (payment.estimate is None or payment.estimate.decision != "approved"):  # loyal free-visit orders too
        raise HTTPException(status_code=400, detail="Kirim rincian biaya dan tunggu persetujuan pelanggan sebelum menyelesaikan servis")

    fields = dict(extra or {})
    if status == "assigned":
        fields.setdefault("needs_reassign", None)
        fields.setdefault("auto_assigned_score", None)
    now = utcnow()
    event = StatusEvent(status=status, label=STATUS_LABELS[status], note=note, at=now)
    if status != "on_the_way":
        fields["live_eta"] = None  # location sharing ends once the technician is no longer on the way
    await db.service_requests.update_one(
        {"id": current.id},
        {"$set": {"status": status, "updated_at": now, **fields}, "$push": {"status_history": event.model_dump()}},
    )

    title, template = NOTIFICATION_COPY[status]
    technician_name = fields.get("technician_name", current.technician_name) or "Teknisi kami"
    notification = Notification(
        request_id=current.id,
        request_code=current.request_code,
        status=status,
        title=title,
        message=template.format(code=current.request_code, tech=technician_name, category=current.category_name),
        created_at=now,
    )
    await db.notifications.insert_one(notification.model_dump())
    if status in {"on_the_way", "completed"}:
        import asyncio

        from lib.wa_notify import spawn_staff

        spawn_staff(current.id, f"op_{status}")

        from lib.whatsapp import send_status_update

        task = asyncio.create_task(send_status_update(current.id, status))
        _BACKGROUND.add(task)
        task.add_done_callback(_BACKGROUND.discard)
    if status == "assigned" and fields.get("technician_id"):
        from lib.push import push_technician

        push_technician(fields["technician_id"], f"Pekerjaan baru {current.request_code}",
                        f"{current.category_name} · {current.preferred_date}, {TIME_SLOT_LABELS[current.time_slot]} · {current.address[:60]}", f"job-{current.id}")
        from lib.wa_notify import spawn_customer, spawn_technician

        spawn_customer(current.id, "technician_assigned")
        spawn_technician(fields["technician_id"], "tech_new_job", current.id)
    if status == "completed":
        from lib.email import send_in_background

        send_in_background(current.id, "proof")
    return await find_request_or_404(current.id)


_BACKGROUND: set = set()  # keep references so background WhatsApp sends aren't garbage-collected


async def notify(current: ServiceRequest, title: str, message: str, kind: str = "info", payment_kind: str | None = None, promo_code: str | None = None) -> None:
    notification = Notification(
        payment_kind=payment_kind,
        promo_code=promo_code,
        request_id=current.id,
        request_code=current.request_code,
        status=current.status,
        title=title,
        message=message,
        kind=kind,
    )
    await db.notifications.insert_one(notification.model_dump())


async def verify_signature(user: dict, signature_photo_id: str | None, skip_reason: str) -> dict:
    """Field technicians must capture the customer's signature or say why they couldn't."""
    if signature_photo_id:
        if await db.photos.count_documents({"id": signature_photo_id}) == 0:
            raise HTTPException(status_code=400, detail="Tanda tangan tidak ditemukan, silakan ulangi")
        return {"signature_photo_id": signature_photo_id, "signature_skip_reason": ""}
    reason = skip_reason.strip()
    if user["role"] not in ADMIN_ROLES and len(reason) < 3:
        raise HTTPException(status_code=400, detail="Minta tanda tangan pelanggan, atau tulis alasan bila tidak memungkinkan")
    return {"signature_photo_id": None, "signature_skip_reason": reason}
