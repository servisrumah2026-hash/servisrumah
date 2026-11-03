import io
import re
import secrets
import uuid

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response

from lib.audit import log_account_event
from lib.auth import hash_password, require_operator
from lib.db import db
from lib.staff_alerts import lock_map
from lib.staff_access import checked_photo_id, get_staff_access, login_url, photo_url
from models.auth import BulkDelete, DeleteResult, TechnicianProfileUpdate, EmailUpdate, AccountCreated, PhotoUpdate, CapacityUpdate, AccountCreate, AccountEvent, DeactivateAccount, DeactivateResult, TechnicianAccount, TemporaryPassword
from models.service import ACTIVE_STATUSES

router = APIRouter(prefix="/operator/accounts", tags=["accounts"], dependencies=[Depends(require_operator)])


async def _accounts() -> list[TechnicianAccount]:
    roster = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(200)
    users = await db.users.find({"role": "technician"}).to_list(500)
    by_tech = {user.get("technician_id"): user for user in users}
    locks = await lock_map([user["email"] for user in users])
    return [
        TechnicianAccount(
            technician_id=tech["id"],
            name=tech["name"],
            phone=tech["phone"],
            specialty=tech["specialty"],
            user_id=by_tech.get(tech["id"], {}).get("id"),
            email=by_tech.get(tech["id"], {}).get("email"),
            active=tech.get("active", True),
            max_per_slot=tech.get("max_per_slot", 3),
            photo_url=photo_url(by_tech.get(tech["id"])),
            locked_until=locks.get(by_tech.get(tech["id"], {}).get("email", "")),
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


@router.get("/export.xlsx")
async def export_accounts() -> Response:
    """One-click Excel of the technician roster: contact details, login and status."""
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    from lib.dates import today_iso

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Teknisi"
    sheet.append(["Nama", "Keahlian", "Telepon / WA", "Email login", "Status", "Login terkunci", "Maks. kunjungan per slot", "Wajib ganti sandi"])
    for cell in sheet[1]:
        cell.font, cell.fill = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor="0F52BA")
    users = {u.get("technician_id"): u for u in await db.users.find({"role": "technician"}).to_list(500)}
    now = datetime.now(timezone.utc)
    for account in await _accounts():
        user = users.get(account.technician_id) or {}
        locked = account.locked_until is not None and account.locked_until.replace(tzinfo=account.locked_until.tzinfo or timezone.utc) > now
        sheet.append([account.name, account.specialty, account.phone, account.email or "Belum punya login", "Aktif" if account.active else "Nonaktif",
                      "Ya" if locked else "", account.max_per_slot, "Ya" if user.get("must_change_password") else ""])
    for index, width in enumerate([26, 22, 18, 32, 11, 14, 22, 18], start=1):
        sheet.column_dimensions[chr(64 + index)].width = width
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    buffer = io.BytesIO()
    workbook.save(buffer)
    return Response(content=buffer.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="teknisi-servisrumah-{today_iso("Asia/Jakarta")}.xlsx"'})


@router.get("/events", response_model=list[AccountEvent])
async def list_account_events(technician_id: str | None = Query(default=None)) -> list[AccountEvent]:
    query = {"technician_id": technician_id} if technician_id else {}
    documents = await db.account_events.find(query).sort("at", -1).to_list(200)
    events = []
    for document in documents:
        at = document["at"]
        events.append(AccountEvent(**{**document, "at": at.replace(tzinfo=timezone.utc) if at.tzinfo is None else at}))
    return events


async def provision_technician(name: str, phone: str, specialty: str, email: str, password: str, actor: dict,
                               photo_id: str | None = None, note: str | None = "") -> str:
    """Roster entry + login account (must change password on first login). Returns the technician id."""
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:20] or "teknisi"
    technician_id = f"tech-{slug}-{uuid.uuid4().hex[:4]}"
    await db.technicians.insert_one({"id": technician_id, "name": name, "phone": phone, "specialty": specialty, "active": True})
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": name,
        "role": "technician",
        "technician_id": technician_id,
        "password_hash": hash_password(password),
        "active": True,
        "must_change_password": True,
    }
    if photo_id:
        user["photo_id"] = photo_id
    await db.users.insert_one(user)
    if note is not None:  # None = caller writes the history entry itself
        await log_account_event(technician_id, name, "created", actor, note or f"Login {email}")
    return technician_id


@router.post("", response_model=AccountCreated)
async def create_account(payload: AccountCreate, request: Request, operator: dict = Depends(require_operator)) -> AccountCreated:
    email = payload.email.strip().lower()
    password = payload.password or (await get_staff_access()).default_password
    if len(password) < 8:
        raise HTTPException(status_code=422, detail="Kata sandi awal minimal 8 karakter")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email sudah dipakai akun lain")
    technician_id = await provision_technician(payload.name.strip(), payload.phone.strip(), payload.specialty.strip(), email, password, operator, note=None)
    url = await login_url(request)
    from lib.whatsapp import send_staff_welcome

    whatsapp = await send_staff_welcome(payload.phone.strip(), payload.name.strip(), url, email, password)
    wa_note = {"sent": "tautan login terkirim via WhatsApp", "skipped": "WhatsApp belum dihubungkan"}.get(whatsapp, f"WhatsApp gagal: {whatsapp}")
    await log_account_event(technician_id, payload.name.strip(), "created", operator, f"Login {email}; {wa_note}")
    return AccountCreated(account=await _account(technician_id), login_url=url, initial_password=password, whatsapp=whatsapp)


@router.post("/technicians/{technician_id}/unlock", response_model=TechnicianAccount)
async def unlock_technician(technician_id: str, operator: dict = Depends(require_operator)) -> TechnicianAccount:
    """Lift the 10-minute login block early (and reset the wrong-password count)."""
    user = await db.users.find_one({"technician_id": technician_id, "role": "technician"})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun teknisi tidak ditemukan")
    result = await db.login_attempts.delete_one({"email": user["email"]})
    if result.deleted_count:
        await log_account_event(technician_id, user["name"], "unlocked", operator, "Kunci login dibuka manual")
    return await _account(technician_id)


@router.put("/technicians/{technician_id}/photo", response_model=TechnicianAccount)
async def set_technician_photo(technician_id: str, payload: PhotoUpdate) -> TechnicianAccount:
    result = await db.users.update_one({"technician_id": technician_id, "role": "technician"}, {"$set": {"photo_id": await checked_photo_id(payload.photo_id)}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Akun teknisi tidak ditemukan")
    return await _account(technician_id)


@router.post("/{user_id}/reset-password", response_model=TemporaryPassword)
async def reset_password(user_id: str, operator: dict = Depends(require_operator)) -> TemporaryPassword:
    user = await _technician_user_or_404(user_id)
    if user.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Aktifkan akun ini terlebih dahulu")
    temporary = f"SR-{secrets.token_urlsafe(6)}"
    await db.users.update_one(
        {"id": user_id}, {"$set": {"password_hash": hash_password(temporary), "must_change_password": True}}
    )
    await db.sessions.delete_many({"user_id": user_id})  # old password's sessions end immediately
    await log_account_event(user["technician_id"], user["name"], "reset_password", operator, "Kata sandi sementara dibuat")
    return TemporaryPassword(email=user["email"], temporary_password=temporary)


@router.put("/{user_id}/email", response_model=TechnicianAccount)
async def change_email(user_id: str, payload: EmailUpdate, operator: dict = Depends(require_operator)) -> TechnicianAccount:
    """Replace a placeholder login email with the technician's real inbox so "Lupa kata sandi" reaches them."""
    user = await _technician_user_or_404(user_id)
    email = payload.email.strip().lower()
    if email == user["email"]:
        raise HTTPException(status_code=400, detail="Email sama dengan yang sekarang")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email sudah dipakai akun lain")
    await db.users.update_one({"id": user_id}, {"$set": {"email": email}})
    await db.login_attempts.delete_one({"email": user["email"]})
    await log_account_event(user["technician_id"], user["name"], "email_changed", operator, f"Email login {user['email']} → {email}")
    return await _account(user["technician_id"])


@router.post("/{user_id}/deactivate", response_model=DeactivateResult)
async def deactivate_account(
    user_id: str, payload: DeactivateAccount, operator: dict = Depends(require_operator)
) -> DeactivateResult:
    user = await _technician_user_or_404(user_id)
    if user.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Akun ini sudah nonaktif")
    technician_id = user["technician_id"]
    await db.users.update_one({"id": user_id}, {"$set": {"active": False}})
    await db.technicians.update_one({"id": technician_id}, {"$set": {"active": False}})
    await db.sessions.delete_many({"user_id": user_id})

    released = reassigned = 0
    if payload.release_active_visits:
        from lib.reassign import NOT_STARTED, reassign_many

        documents = await db.service_requests.find({"technician_id": technician_id, "status": {"$in": ACTIVE_STATUSES}}, {"id": 1}).to_list(500)
        reassigned, flagged = await reassign_many([d["id"] for d in documents], f"{user['name']} dinonaktifkan", NOT_STARTED | {"on_the_way", "in_progress"})
        released = reassigned + flagged
    detail = (
        f"{released} kunjungan aktif dilepas ({reassigned} langsung ke teknisi lain)" if payload.release_active_visits else "Kunjungan aktif tetap atas namanya"
    )
    await log_account_event(technician_id, user["name"], "deactivated", operator, detail)
    return DeactivateResult(account=await _account(technician_id), released_visits=released, reassigned_visits=reassigned)


@router.post("/{user_id}/activate", response_model=TechnicianAccount)
async def activate_account(user_id: str, operator: dict = Depends(require_operator)) -> TechnicianAccount:
    user = await _technician_user_or_404(user_id)
    if user.get("active", True) is not False:
        raise HTTPException(status_code=400, detail="Akun ini sudah aktif")
    await db.users.update_one({"id": user_id}, {"$set": {"active": True}})
    await db.technicians.update_one({"id": user["technician_id"]}, {"$set": {"active": True}})
    await log_account_event(user["technician_id"], user["name"], "activated", operator)
    return await _account(user["technician_id"])


async def _roster_or_404(technician_id: str) -> dict:
    technician = await db.technicians.find_one({"id": technician_id, "deleted": {"$ne": True}})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    return technician


@router.put("/technicians/{technician_id}", response_model=TechnicianAccount)
async def update_profile(technician_id: str, payload: TechnicianProfileUpdate, operator: dict = Depends(require_operator)) -> TechnicianAccount:
    technician = await _roster_or_404(technician_id)
    fields = {"name": payload.name.strip(), "phone": payload.phone.strip(), "specialty": payload.specialty.strip()}
    changes = [f"{label}: {technician.get(key)} → {fields[key]}" for key, label in (("name", "nama"), ("phone", "telepon"), ("specialty", "keahlian")) if technician.get(key) != fields[key]]
    if not changes:
        return await _account(technician_id)
    await db.technicians.update_one({"id": technician_id}, {"$set": fields})
    await db.users.update_one({"technician_id": technician_id, "role": "technician"}, {"$set": {"name": fields["name"]}})
    await log_account_event(technician_id, fields["name"], "profile_changed", operator, "; ".join(changes))
    return await _account(technician_id)


async def _delete_technician(technician: dict, operator: dict) -> DeleteResult:
    """Removes the login and hides the technician everywhere. Finished visits, ratings and payouts keep the name they
    were recorded with; unfinished visits go to another technician (or back to the queue)."""
    from lib.reassign import NOT_STARTED, reassign_many

    technician_id = technician["id"]
    open_ids = [d["id"] for d in await db.service_requests.find({"technician_id": technician_id, "status": {"$in": ACTIVE_STATUSES}}, {"id": 1}).to_list(500)]
    await db.technicians.update_one({"id": technician_id}, {"$set": {"active": False, "deleted": True, "deleted_at": datetime.now(timezone.utc)}})
    reassigned, flagged = await reassign_many(open_ids, f"{technician['name']} dihapus", NOT_STARTED | {"on_the_way", "in_progress"})
    user = await db.users.find_one({"technician_id": technician_id, "role": "technician"})
    if user:
        await db.sessions.delete_many({"user_id": user["id"]})
        await db.push_subscriptions.delete_many({"user_id": user["id"]})
        await db.login_attempts.delete_one({"email": user["email"]})
        await db.users.delete_one({"id": user["id"]})
    await log_account_event(technician_id, technician["name"], "deleted", operator,
                            f"Akun{' ' + user['email'] if user else ''} dihapus; {reassigned + flagged} kunjungan dilepas ({reassigned} ke teknisi lain)")
    return DeleteResult(technician_id=technician_id, name=technician["name"], released_visits=reassigned + flagged, reassigned_visits=reassigned)


@router.delete("/technicians/{technician_id}", response_model=DeleteResult)
async def delete_technician(technician_id: str, operator: dict = Depends(require_operator)) -> DeleteResult:
    return await _delete_technician(await _roster_or_404(technician_id), operator)


@router.post("/technicians/bulk-delete", response_model=list[DeleteResult])
async def bulk_delete(payload: BulkDelete, operator: dict = Depends(require_operator)) -> list[DeleteResult]:
    """Clean up many (e.g. sample/test) technicians at once; unknown or already-deleted ids are skipped."""
    found = await db.technicians.find({"id": {"$in": payload.technician_ids}, "deleted": {"$ne": True}}).to_list(100)
    return [await _delete_technician(technician, operator) for technician in found]


@router.put("/technicians/{technician_id}/capacity", response_model=TechnicianAccount)
async def set_capacity(technician_id: str, payload: CapacityUpdate, operator: dict = Depends(require_operator)) -> TechnicianAccount:
    """Max visits per time slot that customers can self-book onto this technician."""
    technician = await db.technicians.find_one({"id": technician_id})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    previous = technician.get("max_per_slot", 3)
    await db.technicians.update_one({"id": technician_id}, {"$set": {"max_per_slot": payload.max_per_slot}})
    detail = f"Batas per slot {previous} → {payload.max_per_slot}"
    if payload.max_per_slot < previous:
        from lib.dates import today_iso
        from lib.reassign import resolve_all_overflow

        moved, flagged = await resolve_all_overflow(technician_id, today_iso("Asia/Jakarta"))
        if moved or flagged:
            detail += f"; {moved} kunjungan dipindah otomatis, {flagged} perlu teknisi baru"
    await log_account_event(technician_id, technician["name"], "capacity_changed", operator, detail)
    return await _account(technician_id)
