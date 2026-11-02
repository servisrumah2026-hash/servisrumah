"""In-app alerts for staff (operators and super admins), e.g. an account got locked by wrong passwords."""

import uuid
from zoneinfo import ZoneInfo

from lib.db import db
from models.service import utcnow


async def lock_map(emails: list[str]) -> dict:
    """email → locked_until (aware datetime) for accounts still locked right now."""
    from datetime import timezone

    now = utcnow()
    documents = await db.login_attempts.find({"email": {"$in": emails}, "locked_until": {"$ne": None}}).to_list(1000)
    locks = {d["email"]: d["locked_until"].replace(tzinfo=timezone.utc) for d in documents}
    return {email: until for email, until in locks.items() if until > now}


async def alert_account_locked(user: dict, locked_until) -> None:
    """Technician locked → every operator and super admin; operator/super admin locked → super admins only."""
    is_technician = user.get("role") == "technician"
    who = f"Teknisi {user['name']}" if is_technician else f"{'Operator' if user.get('role') == 'operator' else 'Super admin'} {user['name']}"
    await db.staff_alerts.insert_one({
        "id": str(uuid.uuid4()),
        "kind": "account_locked",
        "audience": "operator" if is_technician else "superadmin",
        "title": f"{who} terkunci",
        "message": f"{user['email']} salah sandi 5 kali. Login diblokir sampai {locked_until.astimezone(ZoneInfo('Asia/Jakarta')).strftime('%H.%M')} WIB kecuali dibuka manual.",
        "user_id": user["id"],
        "technician_id": user.get("technician_id"),
        "role": user.get("role"),
        "read_by": [],
        "created_at": utcnow(),
    })
