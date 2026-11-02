"""Technician days off (libur/cuti). A technician on leave is never suggested or assigned for that date."""

from lib.db import db


async def on_leave_ids(date: str) -> set[str]:
    documents = await db.technician_leaves.find({"start_date": {"$lte": date}, "end_date": {"$gte": date}}, {"technician_id": 1}).to_list(500)
    return {d["technician_id"] for d in documents}


async def leave_on(technician_id: str, date: str) -> dict | None:
    return await db.technician_leaves.find_one({"technician_id": technician_id, "start_date": {"$lte": date}, "end_date": {"$gte": date}})
