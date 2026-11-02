"""Account audit trail: who created, reset, (de)activated or changed a technician login, and when."""

import uuid
from datetime import datetime, timezone

from lib.db import db


async def log_account_event(technician_id: str, technician_name: str, action: str, actor: dict, detail: str = "") -> None:
    await db.account_events.insert_one(
        {
            "id": str(uuid.uuid4()),
            "technician_id": technician_id,
            "technician_name": technician_name,
            "action": action,
            "actor_name": actor["name"],
            "detail": detail,
            "at": datetime.now(timezone.utc),
        }
    )
