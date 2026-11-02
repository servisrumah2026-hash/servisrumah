"""Address → lat/lng via Google Geocoding API, cached in Mongo so each address is looked up once."""

import logging
import os
from datetime import timedelta

import httpx

from lib.db import db
from models.service import utcnow

logger = logging.getLogger(__name__)
GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
RETRY_FAILED_AFTER = timedelta(minutes=10)  # e.g. API not yet enabled: try again later, don't hammer

DISABLED_MESSAGE = "Aktifkan Geocoding API di proyek Google Cloud Anda agar alamat kunjungan tampil di peta."


async def geocode(address: str) -> tuple[float | None, float | None, str]:
    """(lat, lng, status) where status is "OK", "NO_KEY", "DENIED", "NOT_FOUND" or "ERROR"."""
    key = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if not key:
        return None, None, "NO_KEY"
    normalised = " ".join(address.lower().split())
    cached = await db.geocodes.find_one({"address": normalised})
    if cached and (cached["status"] in {"OK", "NOT_FOUND"} or utcnow() - cached["at"].replace(tzinfo=utcnow().tzinfo) < RETRY_FAILED_AFTER):
        return cached.get("lat"), cached.get("lng"), cached["status"]

    lat = lng = None
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(GEOCODE_URL, params={"address": address, "key": key, "region": "id", "language": "id"})
        body = response.json()
        google_status = body.get("status")
        if google_status == "OK":
            location = body["results"][0]["geometry"]["location"]
            lat, lng, status = float(location["lat"]), float(location["lng"]), "OK"
        elif google_status == "ZERO_RESULTS":
            status = "NOT_FOUND"
        elif google_status == "REQUEST_DENIED":
            status = "DENIED"
        else:
            status = "ERROR"
    except (httpx.HTTPError, ValueError, KeyError, IndexError):
        status = "ERROR"
    if status != "OK":
        logger.warning("Geocoding status %s", status)
    await db.geocodes.update_one(
        {"address": normalised}, {"$set": {"lat": lat, "lng": lng, "status": status, "at": utcnow()}}, upsert=True
    )
    return lat, lng, status
