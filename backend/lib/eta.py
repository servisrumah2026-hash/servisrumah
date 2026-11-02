"""Drive-time estimate from the technician's live position to the customer's address (Google Routes API)."""

import logging
import os
from datetime import timedelta

import httpx

from models.service import utcnow

logger = logging.getLogger(__name__)
ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
RECOMPUTE_AFTER = timedelta(seconds=60)  # keep Google calls to ~1/min per moving technician


async def drive_estimate(lat: float, lng: float, address: str, point=None) -> tuple[int, int] | None:
    """(duration_seconds, distance_meters), or None if no key / Google refuses / no route."""
    key = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if not key:
        return None
    body = {
        "origin": {"location": {"latLng": {"latitude": lat, "longitude": lng}}},
        "destination": {"location": {"latLng": {"latitude": point.lat, "longitude": point.lng}}} if point else {"address": address},
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
        "languageCode": "id",
        "regionCode": "ID",
    }
    headers = {"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "routes.duration,routes.distanceMeters"}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(ROUTES_URL, json=body, headers=headers)
        if response.is_error:
            logger.warning("ETA Routes API HTTP %s", response.status_code)
            return None
        route = (response.json().get("routes") or [None])[0] or {}
        seconds = round(float(str(route.get("duration", "")).rstrip("s")))
        return seconds, int(route.get("distanceMeters") or 0)
    except (httpx.HTTPError, ValueError, TypeError):
        return None


def needs_recompute(previous: dict | None) -> bool:
    computed = (previous or {}).get("eta_computed_at")
    if computed is None:
        return True
    if computed.tzinfo is None:
        from datetime import timezone
        computed = computed.replace(tzinfo=timezone.utc)
    return utcnow() - computed >= RECOMPUTE_AFTER
