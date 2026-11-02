import re
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import hash_password, require_operator
from lib.db import db
from models.auth import AccountCreate, TechnicianAccount, TemporaryPassword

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
        )
        for tech in roster
    ]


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
        {"id": technician_id, "name": payload.name.strip(), "phone": payload.phone.strip(), "specialty": payload.specialty.strip()}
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
    user = await db.users.find_one({"id": user_id, "role": "technician"})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun teknisi tidak ditemukan")
    temporary = f"SR-{secrets.token_urlsafe(6)}"
    await db.users.update_one({"id": user_id}, {"$set": {"password_hash": hash_password(temporary)}})
    await db.sessions.delete_many({"user_id": user_id})  # old password's sessions end immediately
    return TemporaryPassword(email=user["email"], temporary_password=temporary)
