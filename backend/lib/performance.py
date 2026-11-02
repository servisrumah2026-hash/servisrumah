"""Per-technician performance over a rolling window, derived from status history."""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from lib.db import db
from lib.service_requests import normalise_request
from models.service import PerformanceReport, TechnicianPerformance

JAKARTA = ZoneInfo("Asia/Jakarta")
SLOT_END_HOUR = {"pagi": 11, "siang": 14, "sore": 17}


async def performance_report(days: int = 30) -> PerformanceReport:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    documents = await db.service_requests.find({"technician_id": {"$ne": None}, "created_at": {"$gte": since}}).to_list(10000)
    stats: dict[str, dict] = {}
    for document in documents:
        request = normalise_request(document)
        row = stats.setdefault(request.technician_id, {"assigned": 0, "completed": 0, "cancelled": 0, "travel": [], "on_time": [], "stars": []})
        row["assigned"] += 1
        row["completed"] += request.status == "completed"
        row["cancelled"] += request.status == "cancelled"
        left = next((e.at for e in request.status_history if e.status == "on_the_way"), None)
        arrived = next((e.at for e in request.status_history if e.status == "in_progress"), None)
        if left and arrived and arrived > left:
            row["travel"].append((arrived - left).total_seconds() / 60)
        if arrived:
            deadline = datetime.fromisoformat(request.preferred_date).replace(hour=SLOT_END_HOUR[request.time_slot], tzinfo=JAKARTA)
            row["on_time"].append(arrived <= deadline)
        if request.rating:
            row["stars"].append(request.rating.stars)
    technicians = await db.technicians.find().sort("name", 1).to_list(200)
    rows = []
    for tech in technicians:
        row = stats.get(tech["id"], {"assigned": 0, "completed": 0, "cancelled": 0, "travel": [], "on_time": [], "stars": []})
        closed = row["completed"] + row["cancelled"]
        rows.append(TechnicianPerformance(
            technician_id=tech["id"], name=tech["name"], specialty=tech.get("specialty", ""), active=tech.get("active", True),
            assigned=row["assigned"], completed=row["completed"], cancelled=row["cancelled"],
            completion_rate=round(row["completed"] / closed, 3) if closed else None,
            avg_travel_minutes=round(sum(row["travel"]) / len(row["travel"]), 1) if row["travel"] else None,
            on_time_rate=round(sum(row["on_time"]) / len(row["on_time"]), 3) if row["on_time"] else None,
            avg_rating=round(sum(row["stars"]) / len(row["stars"]), 2) if row["stars"] else None, rating_count=len(row["stars"]),
        ))
    return PerformanceReport(days=days, technicians=rows)


async def completion_rates(days: int = 60) -> dict[str, tuple[float, int]]:
    """technician_id → (completion rate, closed jobs) for the suggestion score."""
    report = await performance_report(days)
    return {t.technician_id: (t.completion_rate, t.completed + t.cancelled) for t in report.technicians if t.completion_rate is not None}
