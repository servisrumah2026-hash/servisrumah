import asyncio
import hmac
import os

from fastapi import APIRouter, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from lib.db import db
from models.service import utcnow

router = APIRouter(prefix="/cron", tags=["cron"])
_TASKS: set = set()


async def _claim_run(request: Request, name: str) -> str | None:
    """Auth + idempotency for platform cron calls. Returns the run id, or None for a duplicate delivery."""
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
        await db.cron_runs.insert_one({"run_id": run_id, "name": name, "started_at": utcnow()})
    except DuplicateKeyError:
        return None
    return run_id


def _background(coro) -> None:
    task = asyncio.create_task(coro)
    _TASKS.add(task)
    task.add_done_callback(_TASKS.discard)


@router.post("/departure", status_code=202)
async def departure(request: Request) -> dict:
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    if await _claim_run(request, "departure") is None:
        return {"status": "duplicate"}
    from lib.push import departure_reminders

    _background(departure_reminders())
    return {"status": "accepted"}


@router.post("/daily", status_code=202)
async def daily(request: Request) -> dict:
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    run_id = await _claim_run(request, "daily")
    if run_id is None:
        return {"status": "duplicate"}
    from lib.daily_jobs import run_daily

    _background(run_daily(run_id))
    return {"status": "accepted"}
