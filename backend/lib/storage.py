"""Emergent managed object storage (per playbook): init once, put/get objects by path."""
import logging
import os

import httpx

logger = logging.getLogger(__name__)

APP_NAME = "servisrumah"
_storage_key: str | None = None


def _storage_url() -> str:
    # `or`, not a default: the platform sets this to "" when it has no value.
    base = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
    return base.rstrip("/") + "/objstore/api/v1/storage"


async def init_storage(force: bool = False) -> str:
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{_storage_url()}/init", json={"emergent_key": os.environ.get("EMERGENT_LLM_KEY")})
        resp.raise_for_status()
        _storage_key = resp.json()["storage_key"]
    return _storage_key


async def put_object(path: str, data: bytes, content_type: str) -> dict:
    for attempt in range(2):
        key = await init_storage(force=attempt > 0)
        async with httpx.AsyncClient(timeout=600) as client:
            resp = await client.put(f"{_storage_url()}/objects/{path}", headers={"X-Storage-Key": key, "Content-Type": content_type}, content=data)
        if resp.status_code == 404 and attempt == 0:
            continue
        resp.raise_for_status()
        return resp.json()
    raise RuntimeError("storage upload failed")


async def download_object_to(path: str, target: str) -> None:
    """Stream an object to a local file (videos are too big to hold in memory per request)."""
    for attempt in range(2):
        key = await init_storage(force=attempt > 0)
        async with httpx.AsyncClient(timeout=600) as client:
            async with client.stream("GET", f"{_storage_url()}/objects/{path}", headers={"X-Storage-Key": key}) as resp:
                if resp.status_code == 404 and attempt == 0:
                    continue
                resp.raise_for_status()
                tmp = target + ".part"
                with open(tmp, "wb") as handle:
                    async for chunk in resp.aiter_bytes(1024 * 1024):
                        handle.write(chunk)
                os.replace(tmp, target)
                return
    raise RuntimeError("storage download failed")
