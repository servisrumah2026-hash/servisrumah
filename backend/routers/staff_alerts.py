from datetime import timedelta, timezone

from fastapi import APIRouter, Depends

from lib.auth import require_operator
from lib.db import db
from lib.staff_alerts import lock_map
from models.service import StaffAlert, StaffAlertList, utcnow

router = APIRouter(prefix="/staff-alerts", tags=["staff-alerts"])


def _audience(user: dict) -> list[str]:
    return ["operator", "superadmin"] if user["role"] == "superadmin" else ["operator"]


@router.get("", response_model=StaffAlertList)
async def list_alerts(user: dict = Depends(require_operator)) -> StaffAlertList:
    query = {"audience": {"$in": _audience(user)}, "created_at": {"$gte": utcnow() - timedelta(days=14)}}
    documents = await db.staff_alerts.find(query).sort("created_at", -1).to_list(30)
    users = {u["id"]: u["email"] async for u in db.users.find({"id": {"$in": [d.get("user_id") for d in documents]}}, {"id": 1, "email": 1})}
    locks = await lock_map(list(users.values()))
    alerts = [StaffAlert(id=d["id"], kind=d["kind"], title=d["title"], message=d["message"], user_id=d.get("user_id"), technician_id=d.get("technician_id"),
                         role=d.get("role"), still_locked=users.get(d.get("user_id"), "") in locks, read=user["id"] in d.get("read_by", []), created_at=d["created_at"].replace(tzinfo=timezone.utc)) for d in documents]
    unreplied = await db.service_requests.count_documents({"rating": {"$ne": None}, "rating.reply": {"$in": [None, ""]}})
    return StaffAlertList(alerts=alerts, unread=sum(not a.read for a in alerts), unreplied_reviews=unreplied)


@router.post("/read-all", response_model=StaffAlertList)
async def read_all(user: dict = Depends(require_operator)) -> StaffAlertList:
    await db.staff_alerts.update_many({"audience": {"$in": _audience(user)}}, {"$addToSet": {"read_by": user["id"]}})
    return await list_alerts(user)
