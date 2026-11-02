import uuid
from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import ADMIN_ROLES, get_current_user
from lib.dates import today_iso
from lib.db import db
from lib.performance import leaderboard
from lib.reassign import reassign_many
from models.service import CLOSED_STATUSES, Leaderboard, LeaveCreate, LeaveResult, TechnicianLeave, utcnow

router = APIRouter(prefix="/technician", tags=["team"])


def _leave(document: dict) -> TechnicianLeave:
    at = document["created_at"]
    return TechnicianLeave(**{**document, "created_at": at.replace(tzinfo=timezone.utc) if at.tzinfo is None else at})


@router.get("/leaderboard", response_model=Leaderboard)
async def get_leaderboard(month: str | None = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"), user: dict = Depends(get_current_user)) -> Leaderboard:
    return await leaderboard(month or today_iso("Asia/Jakarta")[:7])


@router.get("/leaves", response_model=list[TechnicianLeave])
async def list_leaves(user: dict = Depends(get_current_user)) -> list[TechnicianLeave]:
    query: dict = {"end_date": {"$gte": today_iso("Asia/Jakarta")}}
    if user["role"] not in ADMIN_ROLES:
        query["technician_id"] = user.get("technician_id")
    return [_leave(d) for d in await db.technician_leaves.find(query).sort("start_date", 1).to_list(300)]


@router.post("/leaves", response_model=LeaveResult)
async def create_leave(payload: LeaveCreate, user: dict = Depends(get_current_user)) -> LeaveResult:
    is_admin = user["role"] in ADMIN_ROLES
    technician_id = payload.technician_id if is_admin else user.get("technician_id")
    if not technician_id:
        raise HTTPException(status_code=400, detail="Pilih teknisi yang libur")
    technician = await db.technicians.find_one({"id": technician_id})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=400, detail="Tanggal selesai tidak boleh sebelum tanggal mulai")
    if payload.start_date < today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Tanggal libur tidak boleh di masa lalu")
    if await db.technician_leaves.find_one({"technician_id": technician_id, "start_date": {"$lte": payload.end_date}, "end_date": {"$gte": payload.start_date}}):
        raise HTTPException(status_code=409, detail="Sudah ada jadwal libur yang bertumpuk di tanggal itu")
    leave = TechnicianLeave(id=str(uuid.uuid4()), technician_id=technician_id, technician_name=technician["name"], start_date=payload.start_date,
                            end_date=payload.end_date, reason=payload.reason.strip() or "Libur", created_by_name=user["name"], created_at=utcnow())
    await db.technician_leaves.insert_one(leave.model_dump())
    affected = await db.service_requests.find({"technician_id": technician_id, "preferred_date": {"$gte": payload.start_date, "$lte": payload.end_date},
                                               "status": {"$nin": sorted(CLOSED_STATUSES)}}, {"id": 1}).to_list(500)
    moved, flagged = await reassign_many([d["id"] for d in affected], f"{technician['name']} {leave.reason.lower()}")
    return LeaveResult(leave=leave, moved=moved, flagged=flagged)


@router.delete("/leaves/{leave_id}", response_model=TechnicianLeave)
async def delete_leave(leave_id: str, user: dict = Depends(get_current_user)) -> TechnicianLeave:
    document = await db.technician_leaves.find_one({"id": leave_id})
    if document is None or (user["role"] not in ADMIN_ROLES and document["technician_id"] != user.get("technician_id")):
        raise HTTPException(status_code=404, detail="Jadwal libur tidak ditemukan")
    await db.technician_leaves.delete_one({"id": leave_id})
    return _leave(document)
