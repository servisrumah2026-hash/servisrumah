import secrets

from fastapi import APIRouter, HTTPException, Query

from lib.service_requests import notify

from lib.db import db
from lib.service_requests import find_request_or_404, normalise_request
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
    utcnow,
)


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

    photo_ids = list(dict.fromkeys(payload.photo_ids))
    if photo_ids:
        found = await db.photos.count_documents({"id": {"$in": photo_ids}})
        if found != len(photo_ids):
            raise HTTPException(status_code=400, detail="Sebagian foto tidak ditemukan, silakan unggah ulang")

    request = ServiceRequest(
        **{**payload.model_dump(), "photo_ids": photo_ids},
        category_name=category.name,
        status_history=[StatusEvent(status="pending", label=STATUS_LABELS["pending"], note="Permintaan dibuat")],
    )
    await db.service_requests.insert_one(request.model_dump())
    return request


@requests_router.get("/{request_id}", response_model=ServiceRequest)
async def get_service_request(request_id: str) -> ServiceRequest:
    return public_view(await find_request_or_404(request_id))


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
