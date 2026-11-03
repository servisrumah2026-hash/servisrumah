"""Technician auth: bcrypt password hashes + opaque session tokens in an httpOnly cookie."""

import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, Request

from lib.db import db

SESSION_COOKIE = "sr_session"
ADMIN_ROLES = {"operator", "superadmin"}  # super admin = business owner: every operator power plus finance & operators
SUPERADMIN_LOGIN = ("parno86@gmail.com", "Pemilik123!", "Pemilik ServisRumah")  # super admin = owner; also has every operator power
LEGACY_SUPERADMIN_EMAIL = "pemilik@servisrumah.id"  # earlier demo owner login, migrated to the real owner email
SESSION_TTL = timedelta(days=7)

# Demo field accounts, created once (never overwritten, so an operator reset sticks).
SEED_TECHNICIAN_LOGINS = {
    "tech-andi": ("andi@servisrumah.id", "Andi12345!"),
    "tech-budi": ("budi@servisrumah.id", "Budi12345!"),
    "tech-citra": ("citra@servisrumah.id", "Citra12345!"),
}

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


async def get_current_user(request: Request) -> dict:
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
    user = await db.users.find_one({"id": session["user_id"], "role": {"$in": ["superadmin", "operator", "technician"]}})
    if user is None:
        raise HTTPException(status_code=401, detail="Akun tidak ditemukan")
    if user.get("active", True) is False:
        await db.sessions.delete_many({"user_id": user["id"]})
        raise HTTPException(status_code=401, detail="Akun ini sudah dinonaktifkan")
    return user


async def require_operator(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Hanya operator yang dapat melakukan tindakan ini")
    return user


async def require_superadmin(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "superadmin":
        raise HTTPException(status_code=403, detail="Hanya super admin yang dapat melakukan tindakan ini")
    return user


def scope_filter(user: dict) -> dict:
    """Mongo filter limiting a technician to their own visits; operators see everything."""
    return {} if user["role"] in ADMIN_ROLES else {"technician_id": user.get("technician_id") or "__none__"}


async def ensure_seed_data() -> None:
    """Idempotent: technician login account from .env plus the assignable technician roster."""
    owner_email, owner_password, owner_name = SUPERADMIN_LOGIN
    # One-time move of the demo owner account to the real owner email (keeps password, sessions, history).
    if await db.users.find_one({"email": owner_email}) is None:
        await db.users.update_one({"email": LEGACY_SUPERADMIN_EMAIL, "role": "superadmin"}, {"$set": {"email": owner_email}})
        await db.login_attempts.delete_one({"email": LEGACY_SUPERADMIN_EMAIL})

    email = os.environ["TECHNICIAN_EMAIL"].strip().lower()
    password = os.environ["TECHNICIAN_PASSWORD"]
    existing = await db.users.find_one({"email": email})
    if email == owner_email:
        pass  # the owner's super admin account already covers operator work; never downgrade it
    elif existing is None:
        await db.users.insert_one(
            {
                "id": str(uuid.uuid4()),
                "email": email,
                "name": "Operator ServisRumah",
                "role": "operator",
                "password_hash": hash_password(password),
            }
        )
    else:
        fields: dict = {"role": "operator"}
        if not verify_password(password, existing["password_hash"]):
            fields["password_hash"] = hash_password(password)
        await db.users.update_one({"email": email}, {"$set": fields})

    if await db.users.find_one({"email": owner_email}) is None:
        await db.users.insert_one(
            {"id": str(uuid.uuid4()), "email": owner_email, "name": owner_name, "role": "superadmin",
             "password_hash": hash_password(owner_password), "active": True}
        )

    for technician in SEED_TECHNICIANS:
        await db.technicians.update_one({"id": technician["id"]}, {"$set": technician}, upsert=True)
        login_email, login_password = SEED_TECHNICIAN_LOGINS[technician["id"]]
        if await db.users.find_one({"$or": [{"email": login_email}, {"technician_id": technician["id"]}]}) is None:
            await db.users.insert_one(
                {
                    "id": str(uuid.uuid4()),
                    "email": login_email,
                    "name": technician["name"],
                    "role": "technician",
                    "technician_id": technician["id"],
                    "password_hash": hash_password(login_password),
                }
            )
