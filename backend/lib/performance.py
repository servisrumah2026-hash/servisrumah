"""Per-technician performance over a rolling window, derived from status history."""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from lib.db import db
from lib.service_requests import normalise_request
from lib.dates import today_iso
from models.service import Leaderboard, LeaderboardEntry, PerformanceReport, TechnicianPerformance

JAKARTA = ZoneInfo("Asia/Jakarta")
SLOT_END_HOUR = {"pagi": 11, "siang": 14, "sore": 17}


async def _collect(query: dict) -> dict[str, dict]:
    documents = await db.service_requests.find({"technician_id": {"$ne": None}, **query}).to_list(10000)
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
    return stats


def _rate(part: int, whole: int) -> float | None:
    return round(part / whole, 3) if whole else None


async def performance_report(days: int = 30) -> PerformanceReport:
    stats = await _collect({"created_at": {"$gte": datetime.now(timezone.utc) - timedelta(days=days)}})
    technicians = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(200)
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


LEADERBOARD_MIN_JOBS = 3


async def leaderboard(month: str) -> Leaderboard:
    """Monthly ranking by visit date. Score = mean of completion rate and on-time rate; needs LEADERBOARD_MIN_JOBS closed jobs."""
    stats = await _collect({"preferred_date": {"$regex": f"^{month}-"}})
    technicians = await db.technicians.find().to_list(200)
    entries = []
    for tech in technicians:
        row = stats.get(tech["id"])
        if row is None and tech.get("active", True) is False:
            continue
        row = row or {"completed": 0, "cancelled": 0, "on_time": [], "stars": []}
        closed = row["completed"] + row["cancelled"]
        completion = _rate(row["completed"], closed)
        on_time = _rate(sum(row["on_time"]), len(row["on_time"]))
        eligible = closed >= LEADERBOARD_MIN_JOBS and completion is not None
        score = round(100 * (completion + (on_time if on_time is not None else completion)) / 2) if eligible else None
        entries.append(LeaderboardEntry(rank=0, technician_id=tech["id"], name=tech["name"], specialty=tech.get("specialty", ""), completed=row["completed"],
                                        closed=closed, completion_rate=completion, on_time_rate=on_time,
                                        avg_rating=round(sum(row["stars"]) / len(row["stars"]), 2) if row["stars"] else None,
                                        score=score, eligible=eligible, is_champion=False))
    entries.sort(key=lambda e: (not e.eligible, -(e.score or 0), -e.completed, -(e.avg_rating or 0), e.name))
    for index, entry in enumerate(entries, start=1):
        entry.rank = index
    champion = entries[0] if entries and entries[0].eligible else None
    if champion:
        champion.is_champion = True
    return Leaderboard(month=month, current_month=today_iso("Asia/Jakarta")[:7], min_jobs=LEADERBOARD_MIN_JOBS,
                       champion_id=champion.technician_id if champion else None, entries=entries)
