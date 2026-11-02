from datetime import timezone

from fastapi import APIRouter, HTTPException

from lib.db import db
from models.service import ServiceCategory, ServiceRequest, ServiceRequestCreate


router = APIRouter(prefix="/services", tags=["services"])
requests_router = APIRouter(prefix="/service-requests", tags=["service-requests"])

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


def _normalise_request(document: dict) -> ServiceRequest:
    created_at = document.get("created_at")
    if created_at is not None and created_at.tzinfo is None:
        document["created_at"] = created_at.replace(tzinfo=timezone.utc)
    return ServiceRequest(**document)


@router.get("/categories", response_model=list[ServiceCategory])
async def get_categories() -> list[ServiceCategory]:
    return CATEGORIES


@requests_router.get("", response_model=list[ServiceRequest])
async def get_service_requests() -> list[ServiceRequest]:
    documents = await db.service_requests.find().sort("created_at", -1).to_list(100)
    return [_normalise_request(document) for document in documents]


@requests_router.post("", response_model=ServiceRequest)
async def create_service_request(payload: ServiceRequestCreate) -> ServiceRequest:
    category = CATEGORY_BY_ID.get(payload.category_id)
    if category is None:
        raise HTTPException(status_code=400, detail="Kategori layanan tidak ditemukan")

    request = ServiceRequest(
        **payload.model_dump(),
        category_name=category.name,
    )
    await db.service_requests.insert_one(request.model_dump())
    return request


@requests_router.get("/{request_id}", response_model=ServiceRequest)
async def get_service_request(request_id: str) -> ServiceRequest:
    document = await db.service_requests.find_one({"id": request_id})
    if document is None:
        raise HTTPException(status_code=404, detail="Permintaan servis tidak ditemukan")
    return _normalise_request(document)
