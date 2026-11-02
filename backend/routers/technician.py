from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_technician
from lib.db import db
from lib.service_requests import apply_status, find_request_or_404, normalise_request
from models.service import (
    ACTIVE_STATUSES,
    STATUS_LABELS,
    AssignTechnician,
    DashboardSummary,
    ServiceRequest,
    StatusUpdate,
    Technician,
)

router = APIRouter(prefix="/technician", tags=["technician"], dependencies=[Depends(get_current_technician)])


@router.get("/summary", response_model=DashboardSummary)
async def get_summary() -> DashboardSummary:
    collection = db.service_requests
    return DashboardSummary(
        pending=await collection.count_documents({"status": "pending"}),
        active=await collection.count_documents({"status": {"$in": ACTIVE_STATUSES}}),
        completed=await collection.count_documents({"status": "completed"}),
        cancelled=await collection.count_documents({"status": "cancelled"}),
        total=await collection.count_documents({}),
    )


@router.get("/technicians", response_model=list[Technician])
async def get_technicians() -> list[Technician]:
    documents = await db.technicians.find().sort("name", 1).to_list(100)
    return [Technician(**document) for document in documents]


@router.get("/requests", response_model=list[ServiceRequest])
async def get_requests(status: str | None = Query(default=None)) -> list[ServiceRequest]:
    query: dict = {}
    if status:
        if status not in STATUS_LABELS:
            raise HTTPException(status_code=400, detail="Status tidak dikenal")
        query["status"] = status
    documents = await db.service_requests.find(query).sort("created_at", -1).to_list(200)
    return [normalise_request(document) for document in documents]


@router.get("/requests/{request_id}", response_model=ServiceRequest)
async def get_request(request_id: str) -> ServiceRequest:
    return await find_request_or_404(request_id)


@router.post("/requests/{request_id}/accept", response_model=ServiceRequest)
async def accept_request(request_id: str) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if current.status != "pending":
        raise HTTPException(status_code=400, detail="Hanya permintaan baru yang bisa diterima")
    return await apply_status(current, "accepted", note="Permintaan diterima operator")


@router.post("/requests/{request_id}/assign", response_model=ServiceRequest)
async def assign_technician(request_id: str, payload: AssignTechnician) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    technician = await db.technicians.find_one({"id": payload.technician_id})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    if current.technician_id == technician["id"] and current.status == "assigned":
        raise HTTPException(status_code=400, detail="Teknisi ini sudah ditugaskan")
    return await apply_status(
        current,
        "assigned",
        note=f"Ditugaskan ke {technician['name']}",
        extra={"technician_id": technician["id"], "technician_name": technician["name"]},
    )


@router.post("/requests/{request_id}/status", response_model=ServiceRequest)
async def update_status(request_id: str, payload: StatusUpdate) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if payload.status == "pending":
        raise HTTPException(status_code=400, detail="Status tidak bisa dikembalikan ke menunggu konfirmasi")
    if payload.status == current.status:
        raise HTTPException(status_code=400, detail="Status sudah sama")
    if payload.status in {"assigned", "on_the_way", "in_progress"} and not current.technician_id:
        raise HTTPException(status_code=400, detail="Tetapkan teknisi terlebih dahulu")
    return await apply_status(current, payload.status, note=payload.note)
