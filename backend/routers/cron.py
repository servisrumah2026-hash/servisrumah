import asyncio
import hmac
import os

from fastapi import APIRouter, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from lib.db import db
from models.service import utcnow

router = APIRouter(prefix="/cron", tags=["cron"])
_TASKS: set = set()


@router.post("/daily", status_code=202)
async def daily(request: Request) -> dict:
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    header = request.headers.get("authorization", "")
    token = header[7:] if header.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        envelope = await request.json()
    except ValueError:
        envelope = None
    if envelope is not None and not isinstance(envelope, dict):
        raise HTTPException(status_code=400, detail="Invalid body")
    run_id = request.headers.get("x-webhook-id") or (envelope or {}).get("run_id") or f"manual-{utcnow().isoformat()}"
    await db.cron_runs.create_index("run_id", unique=True)
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "name": "daily", "started_at": utcnow()})
    except DuplicateKeyError:
        return {"status": "duplicate"}
    from lib.daily_jobs import run_daily

    task = asyncio.create_task(run_daily(run_id))
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)
    return {"status": "accepted"}
