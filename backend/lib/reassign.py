"""Automatic reassignment: move a visit to the best other technician when its technician can no longer take it
(deactivated, on leave, or the slot is over capacity). With no suitable replacement the visit goes back to the
queue flagged "Perlu teknisi baru"."""

import logging

from lib.db import db
from lib.payments import get_settings
from lib.service_requests import apply_status, find_request_or_404
from lib.suggest import suggest_technicians
from models.service import CLOSED_STATUSES, DEFAULT_MAX_PER_SLOT

logger = logging.getLogger(__name__)
NOT_STARTED = {"pending", "accepted", "assigned"}


async def reassign(request_id: str, reason: str, statuses: set[str] = NOT_STARTED) -> str:
    """Returns "moved", "flagged" or "skipped". Never raises."""
    try:
        request = await find_request_or_404(request_id)
        if request.status not in statuses or not request.technician_id:
            return "skipped"
        settings = await get_settings()
        previous = request.technician_name or "teknisi sebelumnya"
        candidates = [s for s in await suggest_technicians(request) if s.technician_id != request.technician_id and s.slot_taken < s.slot_limit]
        best = candidates[0] if candidates and candidates[0].score >= settings.auto_assign_min_score else None
        if best is not None:
            await apply_status(request, "assigned", note=f"Dipindah otomatis dari {previous} ke {best.name} — {reason} (skor {best.score})",
                               extra={"technician_id": best.technician_id, "technician_name": best.name, "auto_assigned_score": best.score})
            return "moved"
        await apply_status(request, "accepted", note=f"Perlu teknisi baru — {reason}; belum ada pengganti yang cocok",
                           extra={"technician_id": None, "technician_name": None, "auto_assigned_score": None, "needs_reassign": reason})
        from lib.push import push_operators

        push_operators(f"Perlu teknisi pengganti · {request.request_code}", f"{reason[:1].upper()}{reason[1:]}. Belum ada pengganti yang cocok, pilih teknisi di antrean.")
        from lib.wa_notify import spawn_staff

        spawn_staff(request.id, "op_needs_tech", {"alasan": f"Perlu teknisi pengganti — {reason}"})
        return "flagged"
    except Exception as exc:
        logger.exception("reassign failed for %s: %s", request_id, exc)
        return "skipped"


async def reassign_many(request_ids: list[str], reason: str, statuses: set[str] = NOT_STARTED) -> tuple[int, int]:
    outcomes = [await reassign(request_id, reason, statuses) for request_id in request_ids]
    return outcomes.count("moved"), outcomes.count("flagged")


async def resolve_overflow(technician_id: str, date: str, slot: str, reason: str = "slot teknisi bentrok") -> tuple[int, int]:
    """If a technician holds more visits in one slot than their capacity, move the most recently changed extras."""
    technician = await db.technicians.find_one({"id": technician_id}) or {}
    limit = technician.get("max_per_slot", DEFAULT_MAX_PER_SLOT)
    documents = await db.service_requests.find({"technician_id": technician_id, "preferred_date": date, "time_slot": slot,
                                                "status": {"$nin": sorted(CLOSED_STATUSES)}}).sort("updated_at", -1).to_list(100)
    excess = len(documents) - limit
    if excess <= 0:
        return 0, 0
    movable = [d["id"] for d in documents if d["status"] in NOT_STARTED][:excess]
    return await reassign_many(movable, reason)


async def resolve_all_overflow(technician_id: str, from_date: str) -> tuple[int, int]:
    pipeline = [{"$match": {"technician_id": technician_id, "preferred_date": {"$gte": from_date}, "status": {"$nin": sorted(CLOSED_STATUSES)}}},
                {"$group": {"_id": {"date": "$preferred_date", "slot": "$time_slot"}}}]
    moved = flagged = 0
    async for group in db.service_requests.aggregate(pipeline):
        m, f = await resolve_overflow(technician_id, group["_id"]["date"], group["_id"]["slot"], "kapasitas slot teknisi dikurangi")
        moved, flagged = moved + m, flagged + f
    return moved, flagged
