"""Fully automatic assignment: the moment an order enters the queue, give it to the best-scoring technician."""

import logging

from lib.payments import get_settings
from lib.service_requests import apply_status, find_request_or_404
from lib.suggest import suggest_technicians

logger = logging.getLogger(__name__)


async def auto_assign(request_id: str) -> None:
    """Never raises. Skips silently when disabled, already assigned, or no technician meets the minimum score with a free slot."""
    try:
        settings = await get_settings()
        if not settings.auto_assign_enabled:
            return
        request = await find_request_or_404(request_id)
        if request.status != "pending" or request.technician_id:
            return
        best = next((s for s in await suggest_technicians(request) if s.slot_taken < s.slot_limit), None)
        if best is None or best.score < settings.auto_assign_min_score:
            return
        await apply_status(request, "assigned", note=f"Ditugaskan otomatis ke {best.name} (skor {best.score})",
                           extra={"technician_id": best.technician_id, "technician_name": best.name, "auto_assigned_score": best.score})
    except Exception as exc:
        logger.exception("auto assign failed for %s: %s", request_id, exc)
