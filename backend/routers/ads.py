"""Homepage ad slider: super admin uploads flyers (images) and short videos; public carousel."""
import logging
import os
from uuid import uuid4

from fastapi import APIRouter, Depends, Form, HTTPException
from fastapi.responses import FileResponse

from lib.auth import require_superadmin
from lib.db import db
from lib.storage import APP_NAME, download_object_to, put_object
from lib.dates import today_iso
from models.ad import AdItem, AdReorder, AdSchedule, AdUpdate, AdView
from models.service import utcnow
from routers.tutorial_video import UPLOAD_ID, WORK_DIR

logger = logging.getLogger(__name__)
router = APIRouter(tags=["ads"])

MAX_ITEMS = 12
WIB = "Asia/Jakarta"
IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
VIDEO_TYPES = {"video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov"}
MAX_IMAGE = 8 * 1024 * 1024
MAX_VIDEO = 50 * 1024 * 1024


def _status(doc: dict, today: str) -> str:
    if not doc.get("active", True):
        return "hidden"
    if doc.get("starts_on") and today < doc["starts_on"]:
        return "scheduled"
    if doc.get("ends_on") and today > doc["ends_on"]:
        return "ended"
    return "live"


def _item(doc: dict, today: str, unique: int = 0) -> AdItem:
    return AdItem(id=doc["id"], kind=doc["kind"], url=f"/api/ads/file/{doc['id']}", caption=doc.get("caption", ""),
                  active=doc.get("active", True), order=doc.get("order", 0), content_type=doc["content_type"],
                  size=doc.get("size", 0), created_at=doc["created_at"], starts_on=doc.get("starts_on"), ends_on=doc.get("ends_on"),
                  schedule_status=_status(doc, today), opens=doc.get("opens", 0), unique_viewers=unique)


async def _all(active_only: bool) -> list[AdItem]:
    today = today_iso(WIB)
    docs = [doc async for doc in db.ad_items.find({"active": True} if active_only else {}).sort([("order", 1), ("created_at", 1)])]
    if active_only:
        # Public: only items inside their schedule window (WIB), so seasonal flyers disappear by themselves.
        return [_item(doc, today) for doc in docs if _status(doc, today) == "live"]
    uniques = {row["_id"]: row["n"] async for row in db.ad_views.aggregate([{"$group": {"_id": "$ad_id", "n": {"$sum": 1}}}])}
    return [_item(doc, today, uniques.get(doc["id"], 0)) for doc in docs]


@router.get("/ads", response_model=list[AdItem])
async def list_ads() -> list[AdItem]:
    return await _all(active_only=True)


@router.get("/ads/file/{ad_id}")
async def ad_file(ad_id: str) -> FileResponse:
    doc = await db.ad_items.find_one({"id": ad_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Konten tidak ditemukan")
    os.makedirs(WORK_DIR, exist_ok=True)
    local = os.path.join(WORK_DIR, f"ad-{ad_id}.{doc['ext']}")
    if not os.path.exists(local):
        await download_object_to(doc["storage_path"], local)
    return FileResponse(local, media_type=doc["content_type"], headers={"Cache-Control": "public, max-age=604800, immutable"})


@router.get("/superadmin/ads", response_model=list[AdItem])
async def admin_list_ads(_: dict = Depends(require_superadmin)) -> list[AdItem]:
    return await _all(active_only=False)


@router.post("/superadmin/ads/{upload_id}/finish", response_model=AdItem)
async def finish_ad_upload(upload_id: str, content_type: str = Form(...), caption: str = Form(default="", max_length=140), _: dict = Depends(require_superadmin)) -> AdItem:
    if not UPLOAD_ID.match(upload_id):
        raise HTTPException(status_code=400, detail="Sesi unggah tidak valid")
    if await db.ad_items.count_documents({}) >= MAX_ITEMS:
        raise HTTPException(status_code=400, detail=f"Maksimal {MAX_ITEMS} konten. Hapus salah satu dulu.")
    content_type = content_type.lower()
    kind = "image" if content_type in IMAGE_TYPES else "video" if content_type in VIDEO_TYPES else None
    if kind is None:
        raise HTTPException(status_code=400, detail="Format harus JPG/PNG/WEBP atau MP4/WEBM/MOV")
    part = os.path.join(WORK_DIR, f"upload-{upload_id}")
    if not os.path.exists(part) or os.path.getsize(part) == 0:
        raise HTTPException(status_code=400, detail="File kosong")
    size = os.path.getsize(part)
    if size > (MAX_IMAGE if kind == "image" else MAX_VIDEO):
        os.remove(part)
        raise HTTPException(status_code=413, detail="Gambar maks. 8 MB, video maks. 50 MB")
    ad_id = uuid4().hex
    ext = (IMAGE_TYPES | VIDEO_TYPES)[content_type]
    with open(part, "rb") as handle:
        data = handle.read()
    try:
        result = await put_object(f"{APP_NAME}/ads/{ad_id}.{ext}", data, content_type)
    except Exception as exc:  # noqa: BLE001
        logger.error("ad upload failed: %s", exc)
        raise HTTPException(status_code=502, detail="Penyimpanan sedang bermasalah, coba lagi") from exc
    os.replace(part, os.path.join(WORK_DIR, f"ad-{ad_id}.{ext}"))
    last = await db.ad_items.find_one(sort=[("order", -1)])
    doc = {"id": ad_id, "kind": kind, "storage_path": result["path"], "ext": ext, "content_type": content_type, "size": size,
           "caption": caption.strip(), "active": True, "order": (last or {}).get("order", -1) + 1, "created_at": utcnow()}
    await db.ad_items.insert_one(doc)
    return _item(doc, today_iso(WIB))


@router.patch("/superadmin/ads/{ad_id}", response_model=AdItem)
async def update_ad(ad_id: str, payload: AdUpdate, _: dict = Depends(require_superadmin)) -> AdItem:
    changes = {key: (value.strip() if isinstance(value, str) else value) for key, value in payload.model_dump(exclude_none=True).items()}
    doc = await db.ad_items.find_one_and_update({"id": ad_id}, {"$set": changes}, return_document=True) if changes else await db.ad_items.find_one({"id": ad_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Konten tidak ditemukan")
    return _item(doc, today_iso(WIB))


@router.put("/superadmin/ads/{ad_id}/schedule", response_model=AdItem)
async def schedule_ad(ad_id: str, payload: AdSchedule, _: dict = Depends(require_superadmin)) -> AdItem:
    if payload.starts_on and payload.ends_on and payload.ends_on < payload.starts_on:
        raise HTTPException(status_code=400, detail="Tanggal berakhir harus sama atau setelah tanggal mulai")
    doc = await db.ad_items.find_one_and_update({"id": ad_id}, {"$set": {"starts_on": payload.starts_on, "ends_on": payload.ends_on}}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Konten tidak ditemukan")
    return _item(doc, today_iso(WIB))


@router.post("/ads/{ad_id}/view", status_code=204)
async def record_ad_view(ad_id: str, payload: AdView) -> None:
    """Visitor opened a flyer/video large: total opens + unique viewer (per browser)."""
    result = await db.ad_items.update_one({"id": ad_id}, {"$inc": {"opens": 1}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Konten tidak ditemukan")
    await db.ad_views.update_one({"ad_id": ad_id, "session_id": payload.session_id}, {"$setOnInsert": {"ad_id": ad_id, "session_id": payload.session_id, "created_at": utcnow()}}, upsert=True)


@router.post("/superadmin/ads/reorder", response_model=list[AdItem])
async def reorder_ads(payload: AdReorder, _: dict = Depends(require_superadmin)) -> list[AdItem]:
    for index, ad_id in enumerate(payload.ids):
        await db.ad_items.update_one({"id": ad_id}, {"$set": {"order": index}})
    return await _all(active_only=False)


@router.delete("/superadmin/ads/{ad_id}", status_code=204)
async def delete_ad(ad_id: str, _: dict = Depends(require_superadmin)) -> None:
    result = await db.ad_items.delete_one({"id": ad_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Konten tidak ditemukan")
    await db.ad_views.delete_many({"ad_id": ad_id})
