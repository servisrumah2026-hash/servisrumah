import math
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from lib.audit import log_account_event
from lib.auth import STAFF_ROLES, SESSION_COOKIE, SESSION_TTL, create_session, get_current_user, hash_password, verify_password
from lib.db import db
from lib.staff_access import checked_photo_id, gate, mark_staff_host_live, staff_host_live_at, get_staff_access, photo_url
from models.auth import ChangePassword, ForgotPasswordRequest, ForgotPasswordResult, LoginGate, LoginRequest, PhotoUpdate, UserPublic

router = APIRouter(prefix="/auth", tags=["auth"])
MAX_FAILURES = 5
LOCK_DURATION = timedelta(minutes=10)
FAILURE_WINDOW = timedelta(minutes=30)  # failures older than this are forgotten


def failures_fresh(attempt: dict, now: datetime) -> bool:
    last = attempt.get("last_failed_at")
    return last is not None and now - last.replace(tzinfo=timezone.utc) < FAILURE_WINDOW


def to_public(user: dict) -> UserPublic:
    return UserPublic(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        role=user["role"],
        technician_id=user.get("technician_id"),
        must_change_password=bool(user.get("must_change_password", False)),
        photo_url=photo_url(user),
        needs_welcome=user["role"] == "technician" and not user.get("welcomed_at"),
    )


@router.post("/me/welcomed", response_model=UserPublic)
async def finish_welcome(user: dict = Depends(get_current_user)) -> UserPublic:
    await db.users.update_one({"id": user["id"]}, {"$set": {"welcomed_at": datetime.now(timezone.utc)}})
    return to_public(await db.users.find_one({"id": user["id"]}))


@router.post("/login", response_model=UserPublic)
async def login(payload: LoginRequest, response: Response) -> UserPublic:
    email = payload.email.strip().lower()
    now = datetime.now(timezone.utc)
    attempt = await db.login_attempts.find_one({"email": email}) or {}
    locked_until = attempt.get("locked_until")
    if locked_until is not None and locked_until.replace(tzinfo=timezone.utc) > now:
        minutes = max(1, math.ceil((locked_until.replace(tzinfo=timezone.utc) - now).total_seconds() / 60))
        raise HTTPException(status_code=429, detail=f"Akun dikunci sementara karena terlalu banyak salah sandi. Coba lagi dalam {minutes} menit.")
    user = await db.users.find_one({"email": email})
    if user is None or not verify_password(payload.password, user["password_hash"]):
        failures = (attempt.get("failures", 0) if failures_fresh(attempt, now) else 0) + 1
        if failures >= MAX_FAILURES:
            await db.login_attempts.update_one({"email": email}, {"$set": {"failures": 0, "locked_until": now + LOCK_DURATION, "last_failed_at": now}}, upsert=True)
            if user is not None:
                from lib.staff_alerts import alert_account_locked

                await alert_account_locked(user, now + LOCK_DURATION)
            raise HTTPException(status_code=429, detail=f"Terlalu banyak salah sandi. Akun dikunci {int(LOCK_DURATION.total_seconds() // 60)} menit.")
        await db.login_attempts.update_one({"email": email}, {"$set": {"failures": failures, "locked_until": None, "last_failed_at": now}}, upsert=True)
        left = MAX_FAILURES - failures
        raise HTTPException(status_code=401, detail=f"Email atau kata sandi salah. Sisa {left} percobaan sebelum dikunci {int(LOCK_DURATION.total_seconds() // 60)} menit.")
    await db.login_attempts.delete_one({"email": email})
    if user.get("active", True) is False:
        raise HTTPException(status_code=403, detail="Akun ini sudah dinonaktifkan. Hubungi operator.")
    token = await create_session(user["id"])
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_TTL.total_seconds()),
        httponly=True,
        secure=True,
        samesite="lax",
        path="/",
    )
    return to_public(user)


FORGOT_COOLDOWN = timedelta(minutes=5)
FORGOT_MESSAGE = "Jika email itu terdaftar sebagai akun tim aktif, kata sandi sementara sudah dikirim. Periksa kotak masuk atau folder spam."


@router.post("/forgot-password", response_model=ForgotPasswordResult)
async def forgot_password(payload: ForgotPasswordRequest, request: Request) -> ForgotPasswordResult:
    """Same answer whether or not the email exists, so nobody can probe which staff emails are real."""
    email = payload.email.strip().lower()
    now = datetime.now(timezone.utc)
    user = await db.users.find_one({"email": email, "role": {"$in": STAFF_ROLES}})
    if user is None or user.get("active", True) is False:
        return ForgotPasswordResult(message=FORGOT_MESSAGE)
    last = user.get("password_reset_sent_at")
    if last is not None and last.replace(tzinfo=timezone.utc) > now - FORGOT_COOLDOWN:
        raise HTTPException(status_code=429, detail="Kata sandi sementara baru saja dikirim. Tunggu 5 menit sebelum meminta lagi.")
    temporary = f"SR-{secrets.token_urlsafe(6)}"
    from lib.email import send_temporary_password
    from lib.staff_access import login_url

    try:
        await send_temporary_password(user["email"], user["name"], temporary, await login_url(request))
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=f"Email belum bisa dikirim ({exc}). Minta operator atau pemilik mereset kata sandi Anda.") from exc
    # Only switch the password once the email is out, so a failed send never locks someone out.
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(temporary), "must_change_password": True, "password_reset_sent_at": now}})
    await db.sessions.delete_many({"user_id": user["id"]})
    await db.login_attempts.delete_one({"email": email})
    return ForgotPasswordResult(message=FORGOT_MESSAGE)


@router.post("/logout")
async def logout(request: Request, response: Response) -> dict[str, bool]:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        await db.sessions.delete_one({"token": token})
    response.delete_cookie(SESSION_COOKIE, path="/", secure=True, httponly=True, samesite="lax")
    return {"ok": True}


@router.get("/login-gate", response_model=LoginGate)
async def login_gate(request: Request, path: str = "", host: str = "") -> LoginGate:
    """Public: should this host + path show the staff login? See lib.staff_access.gate."""
    access = await get_staff_access()
    allowed, on_staff = gate(access, host, path, live=await staff_host_live_at() is not None)
    if not on_staff:
        return LoginGate(allowed=allowed)
    real_host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip().lower().split(":")[0]
    if real_host == access.staff_host:  # only a genuine visit through the subdomain (not a spoofed ?host=) closes the secret path
        await mark_staff_host_live()
    from lib.business import get_business

    business = await get_business()
    return LoginGate(allowed=allowed, staff_host=True, brand_name=business.name,
                     logo_url=f"/api/photos/{business.logo_photo_id}" if business.logo_photo_id else "/logo.png")


@router.put("/me/photo", response_model=UserPublic)
async def set_my_photo(payload: PhotoUpdate, user: dict = Depends(get_current_user)) -> UserPublic:
    await db.users.update_one({"id": user["id"]}, {"$set": {"photo_id": await checked_photo_id(payload.photo_id)}})
    return to_public(await db.users.find_one({"id": user["id"]}))


@router.get("/session", response_model=UserPublic | None)
async def session(request: Request) -> UserPublic | None:
    """Like /me but returns null for visitors, so public pages can check for a staff login without a 401."""
    try:
        return to_public(await get_current_user(request))
    except HTTPException:
        return None


@router.get("/me", response_model=UserPublic)
async def me(user: dict = Depends(get_current_user)) -> UserPublic:
    return to_public(user)


@router.post("/change-password", response_model=UserPublic)
async def change_password(
    payload: ChangePassword, request: Request, user: dict = Depends(get_current_user)
) -> UserPublic:
    if not verify_password(payload.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Kata sandi saat ini salah")
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=400, detail="Kata sandi baru harus berbeda dari yang lama")
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"password_hash": hash_password(payload.new_password), "must_change_password": False}},
    )
    # Keep this device signed in; end every other session that knew the old password.
    await db.sessions.delete_many({"user_id": user["id"], "token": {"$ne": request.cookies.get(SESSION_COOKIE)}})
    if user["role"] == "technician" and user.get("technician_id"):
        detail = "Mengganti kata sandi sementara" if user.get("must_change_password") else "Mengganti kata sandi"
        await log_account_event(user["technician_id"], user["name"], "password_changed", user, detail)
    return to_public({**user, "must_change_password": False})
