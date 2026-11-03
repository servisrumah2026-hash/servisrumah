"""Staff login address (secret path chosen by the super admin), standard initial password, and account photos."""

import os
from datetime import timezone

from fastapi import HTTPException, Request

from lib.db import db
from models.auth import StaffAccess
from models.service import utcnow

DEFAULT_PASSWORD = "ServisRumah123!"
LEGACY_PATH = "teknisi/login"
RESERVED_PATHS = {"teknisi", "hasil", "pembayaran", "bayar-simulasi", "api", "login", "admin"}


async def get_staff_access() -> StaffAccess:
    document = await db.settings.find_one({"key": "staff_access"}) or {}
    # Env defaults so a fresh (production) database already uses the secret path + staff subdomain; DB values win once saved.
    return StaffAccess(login_path=document.get("login_path", os.environ.get("STAFF_LOGIN_PATH") or None),
                       default_password=document.get("default_password") or DEFAULT_PASSWORD,
                       staff_host=document.get("staff_host", os.environ.get("STAFF_HOST") or None))


async def staff_host_live_at():
    document = await db.settings.find_one({"key": "staff_access"}) or {}
    value = document.get("staff_host_live_at")
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


async def mark_staff_host_live() -> None:
    await db.settings.update_one({"key": "staff_access", "staff_host_live_at": None}, {"$set": {"staff_host_live_at": utcnow()}})


def gate(access: StaffAccess, host: str, path: str, live: bool = False) -> tuple[bool, bool]:
    """(allowed, on_staff_host). Staff subdomain → login at "/" there. Elsewhere only the secret path, and only until the
    subdomain has been reached once (then it's the subdomain only)."""
    host = host.strip().lower().split(":")[0]
    wanted = path.strip("/").lower()
    secret = access.login_path or LEGACY_PATH
    staff = access.staff_host
    if staff and host == staff:
        return wanted in ("", LEGACY_PATH, secret), True
    if staff and live:  # subdomain proven reachable → secret path closed on every other address (main domain included)
        return False, False
    # Until the staff subdomain is live, the secret path keeps working everywhere (main domain too) so the team is never locked out.
    return wanted == secret, False


def app_origin(request: Request | None = None) -> str:
    origin = request.headers.get("origin", "") if request is not None else ""
    return (origin or os.environ.get("APP_URL", "")).rstrip("/")


async def login_url(request: Request | None = None) -> str:
    """Link put in emails/WhatsApp. The staff subdomain is only used once it has actually been reached (DNS + SSL live);
    until then the secret path on the working main domain, so a link never lands on a dead address."""
    access = await get_staff_access()
    if access.staff_host and await staff_host_live_at() is not None:
        return f"https://{access.staff_host}/"
    from lib.site import public_site_url

    return f"{public_site_url() or app_origin(request)}/{access.login_path or LEGACY_PATH}"


def photo_url(user: dict | None) -> str | None:
    photo_id = (user or {}).get("photo_id")
    return f"/api/photos/{photo_id}" if photo_id else None


async def checked_photo_id(photo_id: str | None) -> str | None:
    if photo_id is not None and not await db.photos.find_one({"id": photo_id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="Foto tidak ditemukan, unggah ulang")
    return photo_id
