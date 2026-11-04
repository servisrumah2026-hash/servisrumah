"""Homepage tutorial video: super admin uploads in chunks → object storage; public playback with Range."""
import logging
import os
import re
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from lib.auth import require_superadmin
from lib.db import db
from lib.storage import APP_NAME, download_object_to, put_object
from models.service import utcnow
from datetime import timedelta

from models.tutorial import DEFAULT_TUTORIAL_STEPS, DEFAULT_TUTORIAL_TITLE, TutorialEvent, TutorialPoster, TutorialStats, TutorialVideo, TutorialVideoDetails, UploadSession

logger = logging.getLogger(__name__)
router = APIRouter(tags=["tutorial-video"])

SETTINGS_ID = "tutorial_video"
MAX_VIDEO_BYTES = 200 * 1024 * 1024
CHUNK_SIZE = 8 * 1024 * 1024
VIDEO_TYPES = {"video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov"}
WORK_DIR = "/tmp/servisrumah-video"
UPLOAD_ID = re.compile(r"^[0-9a-f]{32}$")


def _public(document: dict | None) -> TutorialVideo:
    document = document or {}
    version = document.get("version")
    available = bool(document.get("storage_path")) and not document.get("is_deleted", False)
    return TutorialVideo(
        available=available,
        title=document.get("title") or DEFAULT_TUTORIAL_TITLE,
        steps=document.get("steps") or DEFAULT_TUTORIAL_STEPS,
        video_url=f"/api/tutorial-video/file/{version}" if available and version else None,
        content_type=document.get("content_type") if available else None,
        size=document.get("size") if available else None,
        original_filename=document.get("original_filename") if available else None,
        poster_url=f"/api/photos/{document['poster_photo_id']}" if document.get("poster_photo_id") else None,
        updated_at=document.get("updated_at"),
    )


async def _settings() -> dict | None:
    return await db.site_settings.find_one({"_id": SETTINGS_ID})


@router.get("/tutorial-video", response_model=TutorialVideo)
async def get_tutorial_video() -> TutorialVideo:
    return _public(await _settings())


@router.get("/tutorial-video/file/{version}")
async def stream_tutorial_video(version: str) -> FileResponse:
    document = await _settings()
    if not document or document.get("is_deleted") or document.get("version") != version or not document.get("storage_path"):
        raise HTTPException(status_code=404, detail="Video tidak ditemukan")
    os.makedirs(WORK_DIR, exist_ok=True)
    ext = VIDEO_TYPES.get(document["content_type"], "mp4")
    local = os.path.join(WORK_DIR, f"{version}.{ext}")
    if not os.path.exists(local):
        await download_object_to(document["storage_path"], local)
    # FileResponse answers Range requests (206), so the player can seek without downloading everything.
    return FileResponse(local, media_type=document["content_type"], headers={"Cache-Control": "public, max-age=604800, immutable"})


@router.post("/superadmin/tutorial-video/uploads", response_model=UploadSession)
async def start_upload(_: dict = Depends(require_superadmin)) -> UploadSession:
    os.makedirs(WORK_DIR, exist_ok=True)
    upload_id = uuid4().hex
    open(os.path.join(WORK_DIR, f"upload-{upload_id}"), "wb").close()
    return UploadSession(upload_id=upload_id, chunk_size=CHUNK_SIZE)


@router.post("/superadmin/tutorial-video/uploads/{upload_id}/chunk")
async def upload_chunk(upload_id: str, index: int = Query(ge=0), file: UploadFile = File(...), _: dict = Depends(require_superadmin)) -> dict:
    if not UPLOAD_ID.match(upload_id):
        raise HTTPException(status_code=400, detail="Sesi unggah tidak valid")
    part = os.path.join(WORK_DIR, f"upload-{upload_id}")
    if not os.path.exists(part):
        raise HTTPException(status_code=404, detail="Sesi unggah tidak ditemukan, ulangi unggah")
    data = await file.read(CHUNK_SIZE + 1)
    if len(data) > CHUNK_SIZE:
        raise HTTPException(status_code=413, detail="Potongan file terlalu besar")
    if index * CHUNK_SIZE != os.path.getsize(part):
        raise HTTPException(status_code=409, detail="Urutan potongan file tidak sesuai, ulangi unggah")
    if os.path.getsize(part) + len(data) > MAX_VIDEO_BYTES:
        os.remove(part)
        raise HTTPException(status_code=413, detail="Ukuran video maksimal 200 MB")
    with open(part, "ab") as handle:
        handle.write(data)
    return {"received": os.path.getsize(part)}


@router.post("/superadmin/tutorial-video/uploads/{upload_id}/finish", response_model=TutorialVideo)
async def finish_upload(upload_id: str, content_type: str = Form(...), filename: str = Form(...), _: dict = Depends(require_superadmin)) -> TutorialVideo:
    if not UPLOAD_ID.match(upload_id):
        raise HTTPException(status_code=400, detail="Sesi unggah tidak valid")
    content_type = content_type.lower()
    if content_type not in VIDEO_TYPES:
        raise HTTPException(status_code=400, detail="Format video harus MP4, WEBM, atau MOV")
    part = os.path.join(WORK_DIR, f"upload-{upload_id}")
    if not os.path.exists(part) or os.path.getsize(part) == 0:
        raise HTTPException(status_code=400, detail="File video kosong")
    size = os.path.getsize(part)
    version = uuid4().hex
    ext = VIDEO_TYPES[content_type]
    with open(part, "rb") as handle:
        data = handle.read()
    try:
        result = await put_object(f"{APP_NAME}/tutorial/{version}.{ext}", data, content_type)
    except Exception as exc:  # noqa: BLE001 — surface storage outages as a clear message
        logger.error("tutorial video upload failed: %s", exc)
        raise HTTPException(status_code=502, detail="Penyimpanan video sedang bermasalah, coba lagi") from exc
    os.replace(part, os.path.join(WORK_DIR, f"{version}.{ext}"))  # warm the playback cache
    await db.site_settings.update_one(
        {"_id": SETTINGS_ID},
        {"$set": {"storage_path": result["path"], "version": version, "content_type": content_type, "size": size,
                  "original_filename": filename[:200], "is_deleted": False, "updated_at": utcnow()}},
        upsert=True,
    )
    return _public(await _settings())


@router.put("/superadmin/tutorial-video/details", response_model=TutorialVideo)
async def update_details(payload: TutorialVideoDetails, _: dict = Depends(require_superadmin)) -> TutorialVideo:
    steps = [step.strip() for step in payload.steps if step.strip()][:8]
    if not steps:
        raise HTTPException(status_code=400, detail="Isi minimal satu langkah")
    await db.site_settings.update_one({"_id": SETTINGS_ID}, {"$set": {"title": payload.title.strip(), "steps": steps, "updated_at": utcnow()}}, upsert=True)
    return _public(await _settings())


@router.delete("/superadmin/tutorial-video", response_model=TutorialVideo)
async def remove_video(_: dict = Depends(require_superadmin)) -> TutorialVideo:
    # Storage has no delete API: soft-delete; the homepage button disappears immediately.
    await db.site_settings.update_one({"_id": SETTINGS_ID}, {"$set": {"is_deleted": True, "updated_at": utcnow()}}, upsert=True)
    return _public(await _settings())


@router.put("/superadmin/tutorial-video/poster", response_model=TutorialVideo)
async def set_poster(payload: TutorialPoster, _: dict = Depends(require_superadmin)) -> TutorialVideo:
    """Cover image (uploaded via /api/photos) shown before the video plays; null removes it."""
    if payload.photo_id and not await db.photos.find_one({"id": payload.photo_id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="Gambar sampul tidak ditemukan, unggah ulang")
    await db.site_settings.update_one({"_id": SETTINGS_ID}, {"$set": {"poster_photo_id": payload.photo_id, "updated_at": utcnow()}}, upsert=True)
    return _public(await _settings())


@router.post("/tutorial-video/events", status_code=204)
async def record_event(payload: TutorialEvent) -> None:
    """Anonymous viewer funnel (one row per browser session + event, so repeats don't inflate counts)."""
    await db.tutorial_events.update_one(
        {"session_id": payload.session_id, "event": payload.event},
        {"$setOnInsert": {"session_id": payload.session_id, "event": payload.event, "page": payload.page[:120], "created_at": utcnow()}},
        upsert=True,
    )


@router.get("/superadmin/tutorial-video/stats", response_model=TutorialStats)
async def tutorial_stats(days: int = Query(default=30, ge=1, le=365), _: dict = Depends(require_superadmin)) -> TutorialStats:
    since = utcnow() - timedelta(days=days)
    counts = {"open": 0, "play": 0, "complete": 0, "booked": 0}
    async for row in db.tutorial_events.aggregate([{"$match": {"created_at": {"$gte": since}}}, {"$group": {"_id": "$event", "n": {"$sum": 1}}}]):
        counts[row["_id"]] = row["n"]
    by_page: dict[str, int] = {}
    async for row in db.tutorial_events.aggregate([{"$match": {"created_at": {"$gte": since}, "event": "open"}}, {"$group": {"_id": "$page", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 10}]):
        by_page[row["_id"] or "/"] = row["n"]
    played = counts["play"]
    return TutorialStats(
        days=days, opened=counts["open"], played=played, completed=counts["complete"], booked=counts["booked"],
        completion_rate=round(counts["complete"] / played * 100, 1) if played else 0.0,
        booking_rate=round(counts["booked"] / played * 100, 1) if played else 0.0,
        by_page=by_page,
    )


# Same chunked-upload session endpoints under a generic path (used by the ad slider uploads too).
router.add_api_route("/superadmin/uploads", start_upload, methods=["POST"], response_model=UploadSession)
router.add_api_route("/superadmin/uploads/{upload_id}/chunk", upload_chunk, methods=["POST"])
