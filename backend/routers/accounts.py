import re
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import hash_password, require_operator
from lib.db import db
from lib.service_requests import notify, normalise_request
from models.auth import AccountCreate, DeactivateAccount, DeactivateResult, TechnicianAccount, TemporaryPassword
from models.service import ACTIVE_STATUSES, STATUS_LABELS, StatusEvent, utcnow

router = APIRouter(prefix="/operator/accounts", tags=["accounts"], dependencies=[Depends(require_operator)])


async def _accounts() -> list[TechnicianAccount]:
    roster = await db.technicians.find().sort("name", 1).to_list(200)
    users = await db.users.find({"role": "technician"}).to_list(500)
    by_tech = {user.get("technician_id"): user for user in users}
    return [
        TechnicianAccount(
            technician_id=tech["id"],
            name=tech["name"],
            phone=tech["phone"],
            specialty=tech["specialty"],
            user_id=by_tech.get(tech["id"], {}).get("id"),
            email=by_tech.get(tech["id"], {}).get("email"),
            active=tech.get("active", True),
        )
        for tech in roster
    ]


async def _account(technician_id: str) -> TechnicianAccount:
    return next(account for account in await _accounts() if account.technician_id == technician_id)


async def _technician_user_or_404(user_id: str) -> dict:
    user = await db.users.find_one({"id": user_id, "role": "technician"})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun teknisi tidak ditemukan")
    return user


@router.get("", response_model=list[TechnicianAccount])
async def list_accounts() -> list[TechnicianAccount]:
    return await _accounts()


@router.post("", response_model=TechnicianAccount)
async def create_account(payload: AccountCreate) -> TechnicianAccount:
    email = payload.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email sudah dipakai akun lain")
    slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-")[:20] or "teknisi"
    technician_id = f"tech-{slug}-{uuid.uuid4().hex[:4]}"
    await db.technicians.insert_one(
        {
            "id": technician_id,
            "name": payload.name.strip(),
            "phone": payload.phone.strip(),
            "specialty": payload.specialty.strip(),
            "active": True,
        }
    )
    user_id = str(uuid.uuid4())
    await db.users.insert_one(
        {
            "id": user_id,
            "email": email,
            "name": payload.name.strip(),
            "role": "technician",
            "technician_id": technician_id,
            "password_hash": hash_password(payload.password),
            "active": True,
            "must_change_password": True,
        }
    )
    return TechnicianAccount(
        technician_id=technician_id,
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        specialty=payload.specialty.strip(),
        user_id=user_id,
        email=email,
    )


@router.post("/{user_id}/reset-password", response_model=TemporaryPassword)
async def reset_password(user_id: str) -> TemporaryPassword:
    user = await _technician_user_or_404(user_id)
    if user.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Aktifkan akun ini terlebih dahulu")
    temporary = f"SR-{secrets.token_urlsafe(6)}"
    await db.users.update_one(
        {"id": user_id}, {"$set": {"password_hash": hash_password(temporary), "must_change_password": True}}
    )
    await db.sessions.delete_many({"user_id": user_id})  # old password's sessions end immediately
    return TemporaryPassword(email=user["email"], temporary_password=temporary)


@router.post("/{user_id}/deactivate", response_model=DeactivateResult)
async def deactivate_account(user_id: str, payload: DeactivateAccount) -> DeactivateResult:
    user = await _technician_user_or_404(user_id)
    if user.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Akun ini sudah nonaktif")
    technician_id = user["technician_id"]
    await db.users.update_one({"id": user_id}, {"$set": {"active": False}})
    await db.technicians.update_one({"id": technician_id}, {"$set": {"active": False}})
    await db.sessions.delete_many({"user_id": user_id})

    released = 0
    if payload.release_active_visits:
        documents = await db.service_requests.find(
            {"technician_id": technician_id, "status": {"$in": ACTIVE_STATUSES}}
        ).to_list(500)
        for document in documents:
            now = utcnow()
            event = StatusEvent(status="accepted", label=STATUS_LABELS["accepted"], note="Teknisi dilepas, menunggu penugasan ulang", at=now)
            await db.service_requests.update_one(
                {"id": document["id"]},
                {
                    "$set": {"status": "accepted", "technician_id": None, "technician_name": None, "updated_at": now},
                    "$push": {"status_history": event.model_dump()},
                },
            )
            request = normalise_request({**document, "status": "accepted"})
            await notify(request, "Teknisi sedang diganti", f"Kami sedang menyiapkan teknisi pengganti untuk {request.request_code}. Jadwal Anda tetap.")
            released += 1
    return DeactivateResult(account=await _account(technician_id), released_visits=released)


@router.post("/{user_id}/activate", response_model=TechnicianAccount)
async def activate_account(user_id: str) -> TechnicianAccount:
    user = await _technician_user_or_404(user_id)
    await db.users.update_one({"id": user_id}, {"$set": {"active": True}})
    await db.technicians.update_one({"id": user["technician_id"]}, {"$set": {"active": True}})
    return await _account(user["technician_id"])
