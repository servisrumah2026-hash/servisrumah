import re
import secrets
from datetime import timezone

from fastapi import APIRouter, HTTPException, Query, Response

from lib.proof_pdf import build_proof_pdf

from lib.service_requests import notify

from lib.db import db
from lib.payments import get_visit_fee, loyalty_for
from lib.promos import redeem_promo
from models.payment import LoyaltyInfo
from lib.service_requests import find_request_or_404, normalise_request
from models.payment import PaymentInfo
from models.payment import CANCEL_ADMIN_FEE_PERCENT, RefundRequest
from models.service import (
    STATUS_LABELS,
    RatingCreate,
    ServiceCategory,
    ServiceRating,
    ServiceRequest,
    ServiceRequestCreate,
    ShareLink,
    SharedResult,
    StatusEvent,
    CLOSED_STATUSES,
    TIME_SLOT_LABELS,
    DEFAULT_MAX_PER_SLOT,
    CustomerReschedule,
    CustomerCancel,
    CancelPreview,
    TERMS_VERSION,
    CANCEL_REASON_LABELS,
    CUSTOMER_CANCELLABLE,
    SlotAvailability,
    WarrantyClaimCreate,
    WarrantyClaimInfo,
    utcnow,
)
from lib.dates import today_iso


from lib.staff_access import photo_url
from models.service import FeaturedReview, TechnicianProfile, TechnicianReview

router = APIRouter(prefix="/services", tags=["services"])
requests_router = APIRouter(prefix="/service-requests", tags=["service-requests"])
shared_router = APIRouter(prefix="/shared-results", tags=["shared-results"])

CATEGORIES = [
    ServiceCategory(
        id="ac",
        name="AC",
        description="Tidak dingin, bocor, atau perlu cuci AC",
        price_estimate="Mulai dari Rp 75.000",
        icon_key="wind",
    ),
    ServiceCategory(
        id="kulkas",
        name="Kulkas",
        description="Kurang dingin, bunga es, atau kompresor bising",
        price_estimate="Mulai dari Rp 100.000",
        icon_key="refrigerator",
    ),
    ServiceCategory(
        id="mesin_cuci",
        name="Mesin Cuci",
        description="Tidak berputar, bocor, atau modul error",
        price_estimate="Mulai dari Rp 90.000",
        icon_key="washing-machine",
    ),
    ServiceCategory(
        id="kompor",
        name="Kompor",
        description="Api kecil, pemantik mati, atau bocor gas",
        price_estimate="Mulai dari Rp 80.000",
        icon_key="flame",
    ),
    ServiceCategory(
        id="lainnya",
        name="Lainnya",
        description="Microwave, dispenser, pompa air, dan lainnya",
        price_estimate="Konsultasi awal gratis",
        icon_key="package",
    ),
]
CATEGORY_BY_ID = {category.id: category for category in CATEGORIES}


def public_view(request: ServiceRequest) -> ServiceRequest:
    """Customer-facing copy: internal complaint note hidden; live position only while on the way."""
    update: dict = {"complaint_followup": None}
    if request.status != "on_the_way":
        update["live_eta"] = None
    return request.model_copy(update=update)


def parse_ids(raw: str) -> list[str]:
    return [value for value in (part.strip() for part in raw.split(",")) if value][:50]


@router.get("/categories", response_model=list[ServiceCategory])
async def get_categories() -> list[ServiceCategory]:
    return CATEGORIES


@requests_router.get("", response_model=list[ServiceRequest])
async def get_service_requests(ids: str = Query(default="")) -> list[ServiceRequest]:
    """Customers only see the requests whose ids their device stored; the full queue is technician-only."""
    request_ids = parse_ids(ids)
    if not request_ids:
        return []
    # Linked free return visits show up on the customer's device alongside the original request.
    documents = (
        await db.service_requests.find({"$or": [{"id": {"$in": request_ids}}, {"parent_request_id": {"$in": request_ids}}]})
        .sort("created_at", -1)
        .to_list(100)
    )
    return [public_view(normalise_request(document)) for document in documents]


@requests_router.post("", response_model=ServiceRequest)
async def create_service_request(payload: ServiceRequestCreate) -> ServiceRequest:
    category = CATEGORY_BY_ID.get(payload.category_id)
    if category is None:
        raise HTTPException(status_code=400, detail="Kategori layanan tidak ditemukan")
    if payload.customer_location is None:
        raise HTTPException(status_code=422, detail="Titik lokasi wajib diisi agar teknisi tidak salah alamat")
    if not payload.terms_accepted:
        raise HTTPException(status_code=422, detail="Centang persetujuan Syarat & Ketentuan serta Kebijakan Privasi untuk melanjutkan")

    photo_ids = list(dict.fromkeys(payload.photo_ids))
    if photo_ids:
        found = await db.photos.count_documents({"id": {"$in": photo_ids}})
        if found != len(photo_ids):
            raise HTTPException(status_code=400, detail="Sebagian foto tidak ditemukan, silakan unggah ulang")

    visit_fee = await get_visit_fee()
    loyalty = await loyalty_for(payload.phone)
    loyal = LoyaltyInfo(completed_before=loyalty.completed, percent=loyalty.percent, free_visit=loyalty.free_visit) if loyalty.eligible else None
    if loyal and loyal.free_visit:
        visit_fee = 0
    promo = None
    if payload.promo_code.strip():
        try:
            promo = await redeem_promo(payload.promo_code, payload.phone)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    needs_payment_flow = visit_fee > 0 or loyal is not None or promo is not None
    first_status = "awaiting_payment" if visit_fee > 0 else "pending"
    request = ServiceRequest(
        **{**payload.model_dump(), "photo_ids": photo_ids, "promo_code": promo.code if promo else ""},
        category_name=category.name,
        status=first_status,
        payment=PaymentInfo(visit_fee=visit_fee, loyalty=loyal, promo=promo) if needs_payment_flow else None,
        status_history=[StatusEvent(status=first_status, label=STATUS_LABELS[first_status], note="Permintaan dibuat")],
        terms_version=TERMS_VERSION,
        terms_accepted_at=utcnow(),
    )
    await db.service_requests.insert_one(request.model_dump())
    if request.status == "pending":
        from lib.auto_assign import auto_assign

        await auto_assign(request.id)
        request = await find_request_or_404(request.id)
    from lib.email import send_in_background, send_wa_for_document
    from lib.wa_notify import spawn_staff

    spawn_staff(request.id, "op_new_order")
    if request.email:
        send_in_background(request.id, "order_confirmation")
    else:
        send_wa_for_document(request.id, "order_confirmation")
    return request


@requests_router.get("/{request_id}", response_model=ServiceRequest)
async def get_service_request(request_id: str) -> ServiceRequest:
    return public_view(await find_request_or_404(request_id))


@requests_router.get("/{request_id}/technician", response_model=TechnicianProfile | None)
async def get_request_technician(request_id: str) -> TechnicianProfile | None:
    """Customer tracking: photo, name, specialty and rating of the assigned technician (None until assigned)."""
    current = await find_request_or_404(request_id)
    if not current.technician_id or current.status == "cancelled":
        return None
    technician = await db.technicians.find_one({"id": current.technician_id}) or {}
    user = await db.users.find_one({"technician_id": current.technician_id, "role": "technician"}, {"photo_id": 1})
    stars = [d["rating"]["stars"] async for d in db.service_requests.find({"technician_id": current.technician_id, "rating.stars": {"$exists": True}}, {"rating.stars": 1})]
    written = await db.service_requests.find({"technician_id": current.technician_id, "rating.review": {"$nin": ["", None]}},
                                             {"rating": 1, "customer_name": 1}).sort("rating.created_at", -1).to_list(3)
    reviews = [TechnicianReview(stars=d["rating"]["stars"], review=d["rating"]["review"], customer=short_name(d.get("customer_name", "")), reply=d["rating"].get("reply"),
                                created_at=d["rating"]["created_at"].replace(tzinfo=timezone.utc)) for d in written]
    return TechnicianProfile(name=technician.get("name") or current.technician_name or "Teknisi", specialty=technician.get("specialty", ""), photo_url=photo_url(user),
                             avg_rating=round(sum(stars) / len(stars), 1) if stars else None, rating_count=len(stars), reviews=reviews)


def short_name(name: str) -> str:
    parts = name.split()
    if not parts:
        return "Pelanggan"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0].upper()}."


@requests_router.post("/{request_id}/rating", response_model=ServiceRequest)
async def rate_service_request(request_id: str, payload: RatingCreate) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if current.status != "completed":
        raise HTTPException(status_code=400, detail="Penilaian hanya bisa diberikan setelah servis selesai")
    if current.rating is not None:
        raise HTTPException(status_code=409, detail="Servis ini sudah dinilai")
    rating = ServiceRating(stars=payload.stars, review=payload.review.strip())
    result = await db.service_requests.update_one(
        {"id": request_id, "rating": None}, {"$set": {"rating": rating.model_dump()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=409, detail="Servis ini sudah dinilai")
    return public_view(await find_request_or_404(request_id))


@requests_router.post("/{request_id}/share", response_model=ShareLink)
async def create_share_link(request_id: str) -> ShareLink:
    current = await find_request_or_404(request_id)
    if current.status != "completed":
        raise HTTPException(status_code=400, detail="Hasil servis bisa dibagikan setelah servis selesai")
    if current.share_token:
        return ShareLink(share_token=current.share_token)
    token = secrets.token_urlsafe(12)
    await db.service_requests.update_one({"id": request_id, "share_token": None}, {"$set": {"share_token": token}})
    refreshed = await find_request_or_404(request_id)
    return ShareLink(share_token=refreshed.share_token or token)


@shared_router.get("/{token}", response_model=SharedResult)
async def get_shared_result(token: str) -> SharedResult:
    """Public, privacy-safe view: no address, phone, or full customer name."""
    document = await db.service_requests.find_one({"share_token": token})
    if document is None:
        raise HTTPException(status_code=404, detail="Tautan hasil servis tidak ditemukan")
    request = normalise_request(document)
    completed_at = next((event.at for event in reversed(request.status_history) if event.status == "completed"), None)
    return SharedResult(
        request_code=request.request_code,
        category_name=request.category_name,
        issue=request.issue,
        customer_first_name=(request.customer_name.split() or ["Pelanggan"])[0],
        technician_name=request.technician_name,
        completed_at=completed_at,
        before_photo_ids=request.photo_ids,
        after_photo_ids=request.after_photo_ids,
        rating=request.rating,
    )


@requests_router.post("/{request_id}/confirm-presence", response_model=ServiceRequest)
async def confirm_presence(request_id: str) -> ServiceRequest:
    """Customer taps "Saya ada di rumah": the technician sees the visit is confirmed. Idempotent."""
    current = await find_request_or_404(request_id)
    if current.status in CLOSED_STATUSES:
        raise HTTPException(status_code=400, detail="Kunjungan ini sudah ditutup")
    if current.presence_confirmed_at is None:
        result = await db.service_requests.update_one(
            {"id": request_id, "presence_confirmed_at": None}, {"$set": {"presence_confirmed_at": utcnow()}}
        )
        if result.modified_count:
            await notify(current, "Kehadiran dikonfirmasi", "Terima kasih! Teknisi kami tahu Anda ada di rumah saat kunjungan.")
    return public_view(await find_request_or_404(request_id))


CUSTOMER_RESCHEDULABLE = {"pending", "accepted", "assigned"}
SLOTS = ("pagi", "siang", "sore")


async def slot_load(technician_id: str, day: str, slot: str, exclude_id: str | None = None) -> tuple[int, int]:
    """(open visits the technician already has in that slot, their per-slot limit)."""
    technician = await db.technicians.find_one({"id": technician_id}) or {}
    query: dict = {
        "technician_id": technician_id,
        "preferred_date": day,
        "time_slot": slot,
        "status": {"$nin": sorted(CLOSED_STATUSES)},
    }
    if exclude_id:
        query["id"] = {"$ne": exclude_id}
    return await db.service_requests.count_documents(query), technician.get("max_per_slot", DEFAULT_MAX_PER_SLOT)


@requests_router.get("/{request_id}/slot-availability", response_model=SlotAvailability)
async def slot_availability(request_id: str, date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$")) -> SlotAvailability:
    current = await find_request_or_404(request_id)
    if not current.technician_id:
        return SlotAvailability(date=date, technician_name=None, max_per_slot=None, slots={slot: True for slot in SLOTS})
    slots = {}
    limit = DEFAULT_MAX_PER_SLOT
    for slot in SLOTS:
        taken, limit = await slot_load(current.technician_id, date, slot, exclude_id=request_id)
        slots[slot] = taken < limit
    return SlotAvailability(date=date, technician_name=current.technician_name, max_per_slot=limit, slots=slots)


def _human_date(iso: str) -> str:
    months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
    year, month, day = iso.split("-")
    return f"{int(day)} {months[int(month) - 1]} {year}"


def cancel_policy(current: ServiceRequest) -> CancelPreview:
    """Syarat & Ketentuan pembatalan: technician already visited → visit fee forfeited;
    not visited yet → refunded by bank transfer minus a CANCEL_ADMIN_FEE_PERCENT admin fee."""
    payment = current.payment
    paid = bool(payment and payment.visit and payment.visit.status == "paid" and payment.fee_outcome in ("held", "credited"))
    visited = bool(payment and payment.estimate) or any(event.status in ("on_the_way", "in_progress") for event in current.status_history)
    fee = payment.visit.amount if paid and payment and payment.visit else 0
    admin_fee = round(fee * CANCEL_ADMIN_FEE_PERCENT / 100) if fee and not visited else 0
    return CancelPreview(cancellable=current.status in CUSTOMER_CANCELLABLE, fee_paid=fee,
                         outcome="none" if not fee else "forfeit" if visited else "refund", visited=visited,
                         refund_amount=fee - admin_fee if fee and not visited else 0, admin_fee=admin_fee,
                         admin_fee_percent=CANCEL_ADMIN_FEE_PERCENT)


def _rp(value: int) -> str:
    return "Rp " + f"{value:,}".replace(",", ".")


@requests_router.get("/{request_id}/cancel-preview", response_model=CancelPreview)
async def customer_cancel_preview(request_id: str) -> CancelPreview:
    return cancel_policy(await find_request_or_404(request_id))


@requests_router.post("/{request_id}/cancel", response_model=ServiceRequest)
async def customer_cancel(request_id: str, payload: CustomerCancel) -> ServiceRequest:
    """Customer cancels their own order up to the moment the technician departs; the visit fee follows cancel_policy."""
    from lib.push import push_technician
    from lib.service_requests import apply_status
    from lib.wa_notify import spawn_customer, spawn_staff, spawn_technician

    current = await find_request_or_404(request_id)
    if current.status not in CUSTOMER_CANCELLABLE:
        raise HTTPException(status_code=409, detail="Pesanan tidak bisa dibatalkan karena teknisi sudah berangkat atau pesanan sudah ditutup. Hubungi kami lewat WhatsApp.")
    policy = cancel_policy(current)
    extra: dict = {"cancelled_by": "customer"}
    if policy.outcome == "refund":
        bank, number, holder = payload.bank_name.strip(), re.sub(r"[\s-]", "", payload.account_number), payload.account_name.strip()
        if len(bank) < 2 or not number.isdigit() or not 5 <= len(number) <= 20 or len(holder) < 3:
            raise HTTPException(status_code=422, detail="Isi nama bank, nomor rekening (angka), dan nama pemilik rekening untuk pengembalian dana")
        extra["payment.refund_request"] = RefundRequest(bank_name=bank, account_number=number, account_name=holder,
                                                        amount=policy.refund_amount, admin_fee=policy.admin_fee).model_dump()
        extra["payment.fee_outcome"] = "held"  # stays on the super admin refund list until transferred
    elif policy.outcome == "forfeit":
        extra["payment.fee_outcome"] = "forfeited"
    note = payload.note.strip()
    reason = CANCEL_REASON_LABELS[payload.reason] + (f" — {note}" if note else "")
    extra["cancel_reason"] = reason
    await apply_status(current, "cancelled", note=f"Dibatalkan pelanggan: {reason}", extra=extra)
    if policy.outcome == "refund":
        dana = (f"Biaya kunjungan {_rp(policy.fee_paid)} dikembalikan {_rp(policy.refund_amount)} (potongan administrasi {policy.admin_fee_percent}% "
                f"= {_rp(policy.admin_fee)}) lewat transfer ke rekening {extra['payment.refund_request']['bank_name']} a.n. "
                f"{extra['payment.refund_request']['account_name']}, maksimal 2×24 jam kerja.")
        await notify(current, "Pengembalian dana diproses", dana, kind="info")
    elif policy.outcome == "forfeit":
        dana = f"Teknisi sudah melakukan kunjungan, sehingga biaya kunjungan {_rp(policy.fee_paid)} tidak dapat dikembalikan (sesuai Syarat & Ketentuan)."
        await notify(current, "Biaya kunjungan hangus", dana, kind="info")
    else:
        dana = ""
    push_technician(current.technician_id, f"Pesanan dibatalkan {current.request_code}", f"Pelanggan membatalkan: {reason}", f"job-{current.id}")
    spawn_customer(current.id, "cancelled", {"alasan": reason, "dana": dana})
    spawn_technician(current.technician_id, "tech_job_cancelled", current.id, {"alasan": reason})
    spawn_staff(current.id, "op_cancelled", {"alasan": reason, "dana": dana})
    return public_view(await find_request_or_404(request_id))


@requests_router.post("/{request_id}/reschedule", response_model=ServiceRequest)
async def customer_reschedule(request_id: str, payload: CustomerReschedule) -> ServiceRequest:
    """"Tidak bisa hadir": the customer moves the visit themselves. The technician stays on it unless
    they already have another visit in that new slot, in which case it goes back to the operator."""
    current = await find_request_or_404(request_id)
    if current.status not in CUSTOMER_RESCHEDULABLE:
        raise HTTPException(status_code=400, detail="Jadwal tidak bisa diubah karena teknisi sudah berangkat atau kunjungan sudah ditutup")
    if payload.preferred_date < today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Pilih tanggal hari ini atau setelahnya")
    if (payload.preferred_date, payload.time_slot) == (current.preferred_date, current.time_slot):
        raise HTTPException(status_code=400, detail="Pilih jadwal yang berbeda dari jadwal sekarang")

    now = utcnow()
    fields: dict = {
        "preferred_date": payload.preferred_date,
        "time_slot": payload.time_slot,
        "customer_rescheduled_at": now,
        "presence_confirmed_at": None,
        "departure_reminded_at": None,
        "updated_at": now,
    }
    released = False  # capacity is enforced up front, so the technician always stays on the visit
    if current.technician_id:
        taken, limit = await slot_load(current.technician_id, payload.preferred_date, payload.time_slot, exclude_id=request_id)
        if taken >= limit:
            raise HTTPException(status_code=409, detail="Jadwal itu sudah penuh untuk teknisi Anda. Pilih waktu lain.")
    update: dict = {"$set": fields}
    if released and current.status == "assigned":
        event = StatusEvent(status="accepted", label=STATUS_LABELS["accepted"], note="Dijadwal ulang pelanggan, menunggu teknisi pengganti", at=now)
        update["$push"] = {"status_history": event.model_dump()}
    await db.service_requests.update_one({"id": request_id}, update)
    updated = await find_request_or_404(request_id)
    when = f"{_human_date(payload.preferred_date)}, {TIME_SLOT_LABELS[payload.time_slot]}"
    message = f"Kunjungan {updated.request_code} dipindah ke {when}."
    message += " Kami sedang mencarikan teknisi yang tersedia." if released else (f" {updated.technician_name} tetap menangani." if updated.technician_name else "")
    await notify(updated, "Jadwal berhasil diubah", message)
    from lib.push import push_technician

    push_technician(updated.technician_id, f"Jadwal diubah pelanggan {updated.request_code}", f"Kunjungan dipindah ke {when}.", f"job-{updated.id}")
    from lib.wa_notify import spawn_technician

    spawn_technician(updated.technician_id, "tech_schedule_changed", updated.id)
    from lib.wa_notify import spawn_staff

    spawn_staff(updated.id, "op_rescheduled")
    return public_view(updated)


@requests_router.post("/{request_id}/warranty-claim", response_model=ServiceRequest)
async def claim_warranty(request_id: str, payload: WarrantyClaimCreate) -> ServiceRequest:
    """Within 30 days of completion: a free check-up visit, linked to the original job, for the operator to schedule."""
    current = await find_request_or_404(request_id)
    if current.status != "completed" or current.warranty_until is None:
        raise HTTPException(status_code=400, detail="Garansi berlaku setelah servis selesai")
    if utcnow() > current.warranty_until:
        raise HTTPException(status_code=400, detail="Masa garansi 30 hari sudah berakhir")
    if current.warranty_claim is not None:
        raise HTTPException(status_code=409, detail="Garansi untuk servis ini sudah diklaim")
    if payload.preferred_date < today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Pilih tanggal hari ini atau setelahnya")
    description = payload.description.strip()
    claim = ServiceRequest(
        customer_name=current.customer_name,
        phone=current.phone,
        category_id=current.category_id,
        category_name=current.category_name,
        issue=f"Klaim garansi · {current.issue}"[:120],
        address=current.address,
        preferred_date=payload.preferred_date,
        time_slot=payload.time_slot,
        notes=f"Klaim garansi atas {current.request_code}: {description}"[:1000],
        photo_ids=current.after_photo_ids or current.photo_ids,
        status="pending",
        status_history=[StatusEvent(status="pending", label=STATUS_LABELS["pending"], note=f"Klaim garansi untuk {current.request_code}")],
        is_free=True,
        is_warranty=True,
        parent_request_id=current.id,
    )
    result = await db.service_requests.update_one(
        {"id": request_id, "warranty_claim": None},
        {"$set": {"warranty_claim": WarrantyClaimInfo(request_id=claim.id, request_code=claim.request_code, description=description).model_dump()}},
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=409, detail="Garansi untuk servis ini sudah diklaim")
    await db.service_requests.insert_one(claim.model_dump())
    await notify(current, "Klaim garansi diterima", f"Kunjungan cek gratis {claim.request_code} kami terima untuk {_human_date(claim.preferred_date)}. Operator akan segera mengonfirmasi teknisi.")
    return public_view(await find_request_or_404(request_id))


@requests_router.get("/{request_id}/proof.pdf")
async def service_proof_pdf(request_id: str, download: bool = Query(default=False)) -> Response:
    """Printable proof of service for a completed visit (photos, work note, signature, warranty)."""
    current = await find_request_or_404(request_id)
    if current.status != "completed":
        raise HTTPException(status_code=400, detail="Bukti servis tersedia setelah servis selesai")
    pdf = await build_proof_pdf(current)
    disposition = "attachment" if download else "inline"
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="bukti-servis-{current.request_code}.pdf"'},
    )


_HONORIFICS = {"ibu", "bu", "bapak", "pak", "bpk", "mas", "mbak", "kak", "teh", "aa", "a", "kang", "sdr", "sdri", "tn", "ny", "nn"}


def _public_first_name(full_name: str) -> str:
    words = [word for word in full_name.replace(".", " ").split() if word]
    named = [word for word in words if word.lower() not in _HONORIFICS]
    return (named or words or ["Pelanggan"])[0].capitalize()


@router.get("/featured-reviews", response_model=list[FeaturedReview])
async def featured_reviews(limit: int = Query(default=6, ge=1, le=12), category_id: str | None = None) -> list[FeaturedReview]:
    """Latest 5-star reviews with written text, privacy-safe (first name only)."""
    query: dict = {"rating.stars": 5, "rating.review": {"$regex": r"\S.{8,}"}}
    if category_id:
        query["category_id"] = category_id
    cursor = db.service_requests.find(query).sort("rating.created_at", -1).limit(limit)
    reviews: list[FeaturedReview] = []
    async for document in cursor:
        request = normalise_request(document)
        if request.rating is None:
            continue
        reviews.append(FeaturedReview(
            customer_first_name=_public_first_name(request.customer_name),
            category_id=request.category_id,
            category_name=request.category_name,
            issue=request.issue,
            technician_name=request.technician_name,
            stars=request.rating.stars,
            review=request.rating.review.strip(),
            created_at=request.rating.created_at,
            reply=request.rating.reply,
        ))
    return reviews
