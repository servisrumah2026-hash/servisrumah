"""Technician auth: bcrypt password hashes + opaque session tokens in an httpOnly cookie."""

import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import HTTPException, Request

from lib.db import db

SESSION_COOKIE = "sr_session"
SESSION_TTL = timedelta(days=7)

SEED_TECHNICIANS = [
    {"id": "tech-andi", "name": "Andi Saputra", "phone": "081211110001", "specialty": "AC & Kulkas"},
    {"id": "tech-budi", "name": "Budi Hartono", "phone": "081211110002", "specialty": "Mesin Cuci"},
    {"id": "tech-citra", "name": "Citra Lestari", "phone": "081211110003", "specialty": "Kompor & Lainnya"},
]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


async def create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    await db.sessions.insert_one(
        {"token": token, "user_id": user_id, "expires_at": datetime.now(timezone.utc) + SESSION_TTL}
    )
    return token


async def get_current_technician(request: Request) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Silakan masuk terlebih dahulu")
    session = await db.sessions.find_one({"token": token})
    if session is None:
        raise HTTPException(status_code=401, detail="Sesi tidak valid")
    expires_at = session["expires_at"]
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.sessions.delete_one({"token": token})
        raise HTTPException(status_code=401, detail="Sesi telah berakhir")
    user = await db.users.find_one({"id": session["user_id"], "role": "technician"})
    if user is None:
        raise HTTPException(status_code=401, detail="Akun tidak ditemukan")
    return user


async def ensure_seed_data() -> None:
    """Idempotent: technician login account from .env plus the assignable technician roster."""
    email = os.environ["TECHNICIAN_EMAIL"].strip().lower()
    password = os.environ["TECHNICIAN_PASSWORD"]
    existing = await db.users.find_one({"email": email})
    if existing is None:
        await db.users.insert_one(
            {
                "id": str(uuid.uuid4()),
                "email": email,
                "name": "Operator ServisRumah",
                "role": "technician",
                "password_hash": hash_password(password),
            }
        )
    elif not verify_password(password, existing["password_hash"]):
        await db.users.update_one({"email": email}, {"$set": {"password_hash": hash_password(password)}})

    for technician in SEED_TECHNICIANS:
        await db.technicians.update_one({"id": technician["id"]}, {"$set": technician}, upsert=True)
