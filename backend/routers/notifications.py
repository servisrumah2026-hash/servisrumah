from fastapi import APIRouter, HTTPException, Query

from lib.db import db
from lib.service_requests import normalise_notification
from models.service import MarkAllRead, MarkAllReadResult, Notification
from routers.services import parse_ids

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[Notification])
async def get_notifications(request_ids: str = Query(default="")) -> list[Notification]:
    ids = parse_ids(request_ids)
    if not ids:
        return []
    documents = await db.notifications.find({"request_id": {"$in": ids}}).sort("created_at", -1).to_list(100)
    return [normalise_notification(document) for document in documents]


@router.post("/read-all", response_model=MarkAllReadResult)
async def mark_all_read(payload: MarkAllRead) -> MarkAllReadResult:
    if not payload.request_ids:
        return MarkAllReadResult(updated=0)
    result = await db.notifications.update_many(
        {"request_id": {"$in": payload.request_ids}, "read": False}, {"$set": {"read": True}}
    )
    return MarkAllReadResult(updated=result.modified_count)


@router.post("/{notification_id}/read", response_model=Notification)
async def mark_read(notification_id: str) -> Notification:
    document = await db.notifications.find_one_and_update(
        {"id": notification_id}, {"$set": {"read": True}}, return_document=True
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Notifikasi tidak ditemukan")
    return normalise_notification(document)
