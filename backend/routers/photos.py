from uuid import uuid4

from bson import Binary
from fastapi import APIRouter, File, HTTPException, Response, UploadFile

from lib.db import db
from models.service import PhotoUpload, utcnow

router = APIRouter(prefix="/photos", tags=["photos"])

MAX_PHOTO_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"}


@router.post("", response_model=PhotoUpload)
async def upload_photo(file: UploadFile = File(...)) -> PhotoUpload:
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Format foto tidak didukung. Gunakan JPG, PNG, WEBP, GIF, atau HEIC")
    data = await file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran foto maksimal 5 MB")
    if not data:
        raise HTTPException(status_code=400, detail="File foto kosong")

    photo_id = str(uuid4())
    await db.photos.insert_one(
        {"id": photo_id, "content_type": content_type, "size": len(data), "data": Binary(data), "created_at": utcnow()}
    )
    return PhotoUpload(id=photo_id, url=f"/api/photos/{photo_id}", content_type=content_type, size=len(data))


@router.get("/{photo_id}")
async def get_photo(photo_id: str) -> Response:
    document = await db.photos.find_one({"id": photo_id})
    if document is None:
        raise HTTPException(status_code=404, detail="Foto tidak ditemukan")
    return Response(
        content=bytes(document["data"]),
        media_type=document["content_type"],
        headers={"Cache-Control": "private, max-age=86400"},
    )
