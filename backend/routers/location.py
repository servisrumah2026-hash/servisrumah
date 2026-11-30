"""Booking location helpers: address search, Google Maps link parsing, and occupant share links."""
import re
import secrets
from datetime import timedelta
from urllib.parse import unquote, urljoin, urlparse

import httpx
from fastapi import APIRouter, HTTPException, Query

from lib.db import db
from models.location import LocationRequestCreate, LocationRequestCreated, LocationRequestInfo, MapsLinkResolve, PlaceResult
from models.service import GeoPoint, utcnow

router = APIRouter(tags=["location"])

NOMINATIM = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "ServisRumah/1.0 (+https://www.servisrumah.com)"
REQUEST_TTL = timedelta(hours=48)
GOOGLE_HOST = re.compile(r"(^|\.)(google\.[a-z.]+|goo\.gl|g\.co)$")
NUM = r"(-?\d{1,3}\.\d+)"
COORD_PATTERNS = [
    re.compile(rf"!3d{NUM}!4d{NUM}"),  # exact place pin
    re.compile(rf"[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?{NUM},\s*\+?{NUM}"),
    re.compile(rf"/(?:place|search|dir)/[^/]*?{NUM},\s*\+?{NUM}"),
    re.compile(rf"@{NUM},{NUM}"),  # map viewport centre
]
RAW_COORDS = re.compile(rf"^\s*{NUM}\s*,\s*{NUM}\s*$")


def _valid(lat: float, lng: float) -> bool:
    return -90 <= lat <= 90 and -180 <= lng <= 180 and not (lat == 0 and lng == 0)


def _coords_from(text: str) -> tuple[float, float] | None:
    decoded = unquote(unquote(text))
    for pattern in COORD_PATTERNS:
        match = pattern.search(decoded)
        if match and _valid(float(match.group(1)), float(match.group(2))):
            return float(match.group(1)), float(match.group(2))
    return None


async def _geocode(query: str, limit: int = 5) -> list[PlaceResult]:
    try:
        async with httpx.AsyncClient(timeout=10, headers={"User-Agent": USER_AGENT, "Accept-Language": "id"}) as client:
            response = await client.get(NOMINATIM, params={"q": query, "format": "jsonv2", "countrycodes": "id", "limit": limit})
            response.raise_for_status()
            rows = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status_code=502, detail="Pencarian alamat sedang tidak tersedia, geser pin secara manual")
    return [PlaceResult(label=row.get("display_name", ""), lat=float(row["lat"]), lng=float(row["lon"])) for row in rows if row.get("lat")]


@router.get("/location/search", response_model=list[PlaceResult])
async def search_place(q: str = Query(min_length=3, max_length=200)) -> list[PlaceResult]:
    return await _geocode(q)


@router.post("/location/resolve-link", response_model=GeoPoint)
async def resolve_maps_link(payload: MapsLinkResolve) -> GeoPoint:
    text = payload.url.strip()
    raw = RAW_COORDS.match(text)
    if raw and _valid(float(raw.group(1)), float(raw.group(2))):
        return GeoPoint(lat=float(raw.group(1)), lng=float(raw.group(2)), source="link")
    if not text.startswith("http"):
        text = f"https://{text}"
    url = text
    # Follow short-link redirects by hand so every hop stays on a Google host (no open fetches).
    async with httpx.AsyncClient(timeout=10, follow_redirects=False, headers={"User-Agent": USER_AGENT}) as client:
        for _ in range(6):
            host = (urlparse(url).hostname or "").lower()
            if not GOOGLE_HOST.search(host):
                raise HTTPException(status_code=400, detail="Tempel link dari Google Maps (contoh: maps.app.goo.gl/…)")
            found = _coords_from(url)
            if found:
                return GeoPoint(lat=round(found[0], 6), lng=round(found[1], 6), source="link")
            try:
                response = await client.get(url)
            except httpx.HTTPError:
                raise HTTPException(status_code=502, detail="Link Google Maps belum bisa dibuka, coba lagi atau geser pin")
            if response.is_redirect and response.headers.get("location"):
                url = urljoin(url, response.headers["location"])
                continue
            found = _coords_from(response.text[:400_000])
            if found:
                return GeoPoint(lat=round(found[0], 6), lng=round(found[1], 6), source="link")
            break
    query = re.search(r"[?&](?:q|query)=([^&]+)", url) or re.search(r"/place/([^/@]+)", url)
    if query:
        hits = await _geocode(unquote(query.group(1)).replace("+", " "), limit=1)
        if hits:
            return GeoPoint(lat=hits[0].lat, lng=hits[0].lng, source="link")
    raise HTTPException(status_code=422, detail="Titik lokasi tidak ditemukan di link ini. Pastikan link berasal dari tombol Bagikan di Google Maps")


@router.post("/location-requests", response_model=LocationRequestCreated)
async def create_location_request(payload: LocationRequestCreate) -> LocationRequestCreated:
    token = secrets.token_urlsafe(12)
    now = utcnow()
    await db.location_requests.insert_one({"token": token, "address": payload.address.strip(), "location": None, "created_at": now, "expires_at": now + REQUEST_TTL})
    return LocationRequestCreated(token=token)


async def _find_request(token: str) -> dict:
    document = await db.location_requests.find_one({"token": token}, {"_id": 0})
    if document is None:
        raise HTTPException(status_code=404, detail="Link lokasi tidak ditemukan")
    return document


def _info(document: dict) -> LocationRequestInfo:
    expires = document["expires_at"]
    expired = (expires.replace(tzinfo=utcnow().tzinfo) if expires.tzinfo is None else expires) < utcnow()
    location = document.get("location")
    status = "shared" if location else "expired" if expired else "waiting"
    return LocationRequestInfo(status=status, address=document.get("address", ""), location=GeoPoint(**location) if location else None)


@router.get("/location-requests/{token}", response_model=LocationRequestInfo)
async def get_location_request(token: str) -> LocationRequestInfo:
    return _info(await _find_request(token))


@router.put("/location-requests/{token}", response_model=LocationRequestInfo)
async def share_location_request(token: str, payload: GeoPoint) -> LocationRequestInfo:
    document = await _find_request(token)
    if _info(document).status == "expired":
        raise HTTPException(status_code=410, detail="Link lokasi sudah kedaluwarsa, minta link baru ke pemesan")
    location = payload.model_dump() | {"source": "occupant"}
    await db.location_requests.update_one({"token": token}, {"$set": {"location": location, "shared_at": utcnow()}})
    return _info(document | {"location": location})
