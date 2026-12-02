"""Technician auth: bcrypt password hashes + opaque session tokens in an httpOnly cookie."""

import secrets
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, Request

from lib.db import db

SESSION_COOKIE = "sr_session"
STAFF_ROLES = ["superadmin", "operator", "technician", "assessor"]
REVIEWER_ROLES = {"operator", "superadmin", "assessor"}  # who may approve technician applications
ASSESSOR_PATHS = ("/api/auth/", "/api/push/", "/api/applications")  # assessors only review applicants
ADMIN_ROLES = {"operator", "superadmin"}  # super admin = business owner: every operator power plus finance & operators
SUPERADMIN_LOGIN = ("parno86@gmail.com", "Pemilik123!", "Pemilik ServisRumah")  # super admin = owner; also has every operator power
EXTRA_SUPERADMINS = [("servisrumah2026@gmail.com", "Super Admin ServisRumah")]
EXTRA_SUPERADMIN_INITIAL_PASSWORD = "ServisRumah123!"  # forced change on first login
LEGACY_SUPERADMIN_EMAIL = "pemilik@servisrumah.id"  # earlier demo owner login, migrated to the real owner email
SESSION_TTL = timedelta(days=7)

# Sample accounts from the demo phase; switched off once by retire_demo_accounts().
SEED_TECHNICIAN_LOGINS = {
    "tech-andi": ("andi@servisrumah.id", "Andi12345!"),
    "tech-budi": ("budi@servisrumah.id", "Budi12345!"),
    "tech-citra": ("citra@servisrumah.id", "Citra12345!"),
}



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
    user = await db.users.find_one({"id": session["user_id"], "role": {"$in": STAFF_ROLES}})
    if user is None:
        raise HTTPException(status_code=401, detail="Akun tidak ditemukan")
    if user.get("active", True) is False:
        await db.sessions.delete_many({"user_id": user["id"]})
        raise HTTPException(status_code=401, detail="Akun ini sudah dinonaktifkan")
    if user["role"] == "assessor" and not request.url.path.startswith(ASSESSOR_PATHS):
        raise HTTPException(status_code=403, detail="Akun asesor hanya untuk menilai pendaftaran teknisi")
    return user


async def require_operator(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Hanya operator yang dapat melakukan tindakan ini")
    return user


async def require_reviewer(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] not in REVIEWER_ROLES:
        raise HTTPException(status_code=403, detail="Hanya operator, super admin, atau asesor yang dapat menilai pendaftaran")
    return user


async def require_superadmin(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "superadmin":
        raise HTTPException(status_code=403, detail="Hanya super admin yang dapat melakukan tindakan ini")
    return user


def scope_filter(user: dict) -> dict:
    """Mongo filter limiting a technician to their own visits; operators see everything."""
    return {} if user["role"] in ADMIN_ROLES else {"technician_id": user.get("technician_id") or "__none__"}


async def ensure_seed_data() -> None:
    """Idempotent: the owner's super admin account, then a one-time switch-off of the sample accounts."""
    owner_email, owner_password, owner_name = SUPERADMIN_LOGIN
    # One-time move of the demo owner account to the real owner email (keeps password, sessions, history).
    if await db.users.find_one({"email": owner_email}) is None:
        await db.users.update_one({"email": LEGACY_SUPERADMIN_EMAIL, "role": "superadmin"}, {"$set": {"email": owner_email}})
        await db.login_attempts.delete_one({"email": LEGACY_SUPERADMIN_EMAIL})

    if await db.users.find_one({"email": owner_email}) is None:
        await db.users.insert_one(
            {"id": str(uuid.uuid4()), "email": owner_email, "name": owner_name, "role": "superadmin",
             "password_hash": hash_password(owner_password), "active": True}
        )

    # Extra owner-level accounts: created once with the standard initial password, must change it on first login.
    for email, name in EXTRA_SUPERADMINS:
        if await db.users.find_one({"email": email}) is None:
            await db.users.insert_one(
                {"id": str(uuid.uuid4()), "email": email, "name": name, "role": "superadmin",
                 "password_hash": hash_password(EXTRA_SUPERADMIN_INITIAL_PASSWORD), "must_change_password": True, "active": True}
            )

    await retire_demo_accounts()


DEMO_OPERATOR_EMAIL = "teknisi@servisrumah.id"


async def retire_demo_accounts() -> None:
    """One time per database: switch off the sample operator + sample technicians so only the real team can log in.
    Their unfinished visits go to another active technician, or back to the queue as "perlu teknisi baru".
    Runs once, so a super admin can still reactivate any of them later from the panel."""
    if await db.settings.find_one({"_id": "demo_accounts_retired"}):
        return
    emails = [DEMO_OPERATOR_EMAIL, *(login for login, _ in SEED_TECHNICIAN_LOGINS.values())]
    demo_users = await db.users.find({"email": {"$in": emails}, "role": {"$in": ["operator", "technician"]}}).to_list(20)
    ids = [u["id"] for u in demo_users]
    await db.users.update_many({"id": {"$in": ids}}, {"$set": {"active": False}})
    await db.sessions.delete_many({"user_id": {"$in": ids}})
    tech_ids = list(SEED_TECHNICIAN_LOGINS)
    await db.technicians.update_many({"id": {"$in": tech_ids}}, {"$set": {"active": False}})
    from lib.reassign import NOT_STARTED, reassign_many

    open_ids = [d["id"] for d in await db.service_requests.find({"technician_id": {"$in": tech_ids}, "status": {"$in": sorted(NOT_STARTED | {"on_the_way", "in_progress"})}}, {"id": 1}).to_list(1000)]
    await reassign_many(open_ids, "akun teknisi contoh dinonaktifkan", NOT_STARTED | {"on_the_way", "in_progress"})
    await db.settings.insert_one({"_id": "demo_accounts_retired", "at": datetime.now(timezone.utc), "users": len(ids)})
