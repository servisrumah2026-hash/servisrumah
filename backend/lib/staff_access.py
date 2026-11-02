"""Staff login address (secret path chosen by the super admin), standard initial password, and account photos."""

import os

from fastapi import HTTPException, Request

from lib.db import db
from models.auth import StaffAccess

DEFAULT_PASSWORD = "ServisRumah123!"
LEGACY_PATH = "teknisi/login"
RESERVED_PATHS = {"teknisi", "hasil", "pembayaran", "bayar-simulasi", "api", "login", "admin"}


async def get_staff_access() -> StaffAccess:
    document = await db.settings.find_one({"key": "staff_access"}) or {}
    return StaffAccess(login_path=document.get("login_path"), default_password=document.get("default_password") or DEFAULT_PASSWORD)


def app_origin(request: Request | None = None) -> str:
    origin = request.headers.get("origin", "") if request is not None else ""
    return (origin or os.environ.get("APP_URL", "")).rstrip("/")


async def login_url(request: Request | None = None) -> str:
    access = await get_staff_access()
    return f"{app_origin(request)}/{access.login_path or LEGACY_PATH}"


def photo_url(user: dict | None) -> str | None:
    photo_id = (user or {}).get("photo_id")
    return f"/api/photos/{photo_id}" if photo_id else None


async def checked_photo_id(photo_id: str | None) -> str | None:
    if photo_id is not None and not await db.photos.find_one({"id": photo_id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="Foto tidak ditemukan, unggah ulang")
    return photo_id
