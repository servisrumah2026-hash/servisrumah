"""Chunked uploads stored in MongoDB, so every chunk can land on any backend replica.

Production runs several backend pods behind the load balancer; a local temp file only exists on the pod
that received the first chunk. Chunks (≤ 8 MB, under the 16 MB BSON limit) are kept in `upload_chunks`
and reassembled on `finish`. Abandoned sessions expire after a day via TTL indexes.
"""
from datetime import datetime, timezone
from uuid import uuid4

from bson import Binary
from fastapi import HTTPException

from lib.db import db

CHUNK_SIZE = 8 * 1024 * 1024
_indexes_ready = False


async def _ensure_indexes() -> None:
    global _indexes_ready
    if _indexes_ready:
        return
    await db.upload_sessions.create_index("created_at", expireAfterSeconds=86400)
    await db.upload_chunks.create_index("created_at", expireAfterSeconds=86400)
    await db.upload_chunks.create_index([("upload_id", 1), ("index", 1)], unique=True)
    _indexes_ready = True


async def start() -> str:
    await _ensure_indexes()
    upload_id = uuid4().hex
    await db.upload_sessions.insert_one({"_id": upload_id, "chunks": 0, "received": 0, "created_at": datetime.now(timezone.utc)})
    return upload_id


async def add_chunk(upload_id: str, index: int, data: bytes, max_bytes: int, too_big_detail: str) -> int:
    if len(data) > CHUNK_SIZE:
        raise HTTPException(status_code=413, detail="Potongan file terlalu besar")
    session = await db.upload_sessions.find_one({"_id": upload_id})
    if not session:
        raise HTTPException(status_code=404, detail="Sesi unggah tidak ditemukan, ulangi unggah")
    if session["chunks"] != index:
        raise HTTPException(status_code=409, detail="Urutan potongan file tidak sesuai, ulangi unggah")
    if session["received"] + len(data) > max_bytes:
        await discard(upload_id)
        raise HTTPException(status_code=413, detail=too_big_detail)
    await db.upload_chunks.update_one(
        {"upload_id": upload_id, "index": index},
        {"$set": {"data": Binary(data), "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    updated = await db.upload_sessions.find_one_and_update(
        {"_id": upload_id, "chunks": index}, {"$inc": {"chunks": 1, "received": len(data)}}, return_document=True
    )
    if not updated:
        raise HTTPException(status_code=409, detail="Urutan potongan file tidak sesuai, ulangi unggah")
    return updated["received"]


async def assemble(upload_id: str) -> bytes:
    """Whole file bytes (empty if the session is unknown or has no chunks)."""
    parts = [doc["data"] async for doc in db.upload_chunks.find({"upload_id": upload_id}).sort("index", 1)]
    return b"".join(parts)


async def discard(upload_id: str) -> None:
    await db.upload_chunks.delete_many({"upload_id": upload_id})
    await db.upload_sessions.delete_one({"_id": upload_id})
