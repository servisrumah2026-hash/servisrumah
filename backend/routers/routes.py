"""Daily route sheet per technician: manual stop order, optional Google Maps optimisation."""

from lib.auth import ADMIN_ROLES

import logging
import os

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_user
from lib.dates import today_iso
from lib.db import db
from lib.service_requests import normalise_request
from models.service import RouteDay, RouteLeg, RouteOptimize, RouteOrderUpdate, ServiceRequest, utcnow

router = APIRouter(prefix="/technician/route", tags=["route"])
logger = logging.getLogger(__name__)

ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
FIELD_MASK = (
    "routes.optimizedIntermediateWaypointIndex,routes.distanceMeters,routes.duration,"
    "routes.legs.distanceMeters,routes.legs.duration"
)
MAX_INTERMEDIATES = 25
SLOT_ORDER = {"pagi": 0, "siang": 1, "sore": 2}


def parse_seconds(value: object) -> int | None:
    text = str(value or "").rstrip("s")
    try:
        return round(float(text))
    except ValueError:
        return None


def maps_key() -> str:
    return os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()


async def resolve_technician(user: dict, technician_id: str | None) -> dict:
    """Technicians always get their own sheet; operators must name one."""
    target = user.get("technician_id") if user["role"] not in ADMIN_ROLES else technician_id
    if not target:
        raise HTTPException(status_code=400, detail="Pilih teknisi terlebih dahulu")
    technician = await db.technicians.find_one({"id": target})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    return technician


async def load_day(technician: dict, day: str) -> RouteDay:
    documents = await db.service_requests.find(
        {"technician_id": technician["id"], "preferred_date": day, "status": {"$ne": "cancelled"}}
    ).to_list(200)
    stops = [normalise_request(document) for document in documents]
    stops.sort(key=lambda stop: (SLOT_ORDER[stop.time_slot], stop.created_at))
    saved = await db.route_orders.find_one({"technician_id": technician["id"], "date": day}) or {}
    position = {request_id: index for index, request_id in enumerate(saved.get("request_ids", []))}
    # Saved order first; visits added since then fall in after, in slot order.
    stops.sort(key=lambda stop: position.get(stop.id, len(position)))
    return RouteDay(
        date=day,
        today=today_iso("Asia/Jakarta"),
        technician_id=technician["id"],
        technician_name=technician["name"],
        stops=stops,
        optimized=bool(saved.get("optimized", False)),
        maps_enabled=bool(maps_key()),
        distance_meters=saved.get("distance_meters"),
        duration_seconds=saved.get("duration_seconds"),
        # Legs belong to the optimised order only; a stop added since then simply has none.
        legs=[RouteLeg(**leg) for leg in saved.get("legs", []) if leg["request_id"] in {stop.id for stop in stops}],
    )


async def save_order(technician_id: str, day: str, ids: list[str], **extra) -> None:
    await db.route_orders.update_one(
        {"technician_id": technician_id, "date": day},
        {"$set": {"request_ids": ids, "updated_at": utcnow(), "optimized": False,
                  "distance_meters": None, "duration_seconds": None, "legs": [], **extra}},
        upsert=True,
    )



def waypoint(stop) -> dict:
    """Prefer the customer's shared GPS pin over the typed address."""
    if stop.customer_location:
        return {"location": {"latLng": {"latitude": stop.customer_location.lat, "longitude": stop.customer_location.lng}}}
    return {"address": stop.address}

@router.get("", response_model=RouteDay)
async def get_route(
    date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    technician_id: str | None = Query(default=None),
    user: dict = Depends(get_current_user),
) -> RouteDay:
    technician = await resolve_technician(user, technician_id)
    return await load_day(technician, date or today_iso("Asia/Jakarta"))


@router.put("", response_model=RouteDay)
async def set_route_order(payload: RouteOrderUpdate, user: dict = Depends(get_current_user)) -> RouteDay:
    technician = await resolve_technician(user, payload.technician_id)
    current = await load_day(technician, payload.date)
    ids = list(dict.fromkeys(payload.request_ids))
    if sorted(ids) != sorted(stop.id for stop in current.stops):
        raise HTTPException(status_code=400, detail="Daftar kunjungan berubah, muat ulang lalu coba lagi")
    await save_order(technician["id"], payload.date, ids)
    return await load_day(technician, payload.date)


@router.post("/optimize", response_model=RouteDay)
async def optimize_route(payload: RouteOptimize, user: dict = Depends(get_current_user)) -> RouteDay:
    key = maps_key()
    if not key:
        raise HTTPException(status_code=400, detail="Urutan otomatis belum aktif — kunci Google Maps belum dipasang")
    technician = await resolve_technician(user, payload.technician_id)
    current = await load_day(technician, payload.date)
    stops = current.stops
    if len(stops) < 3:
        raise HTTPException(status_code=400, detail="Butuh minimal 3 kunjungan untuk diurutkan otomatis")
    if len(stops) - 1 > MAX_INTERMEDIATES:
        raise HTTPException(status_code=400, detail="Terlalu banyak kunjungan untuk diurutkan otomatis")

    # Round trip from the first stop: every other stop is free to move.
    origin = waypoint(stops[0])
    body = {
        "origin": origin,
        "destination": origin,
        "intermediates": [{**waypoint(stop), "via": False} for stop in stops[1:]],
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
        "optimizeWaypointOrder": True,
        "languageCode": "id",
        "regionCode": "ID",
    }
    headers = {"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(ROUTES_URL, json=body, headers=headers)
        if response.status_code == 403:
            logger.warning("Routes API HTTP 403 (API disabled or key restricted)")
            raise HTTPException(
                status_code=400,
                detail="Google menolak kunci ini: aktifkan Routes API di proyek Google Cloud Anda. Urutan manual tetap dipakai.",
            )
        if response.is_error:
            logger.warning("Routes API HTTP %s", response.status_code)
            raise RuntimeError("routes error")
        route = (response.json().get("routes") or [None])[0]
        indexes = (route or {}).get("optimizedIntermediateWaypointIndex")
        if not isinstance(indexes, list) or sorted(indexes) != list(range(len(stops) - 1)):
            raise RuntimeError("invalid order")
    except (httpx.HTTPError, RuntimeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Google Maps belum bisa mengurutkan alamat ini. Urutan manual tetap dipakai.",
        )

    ordered = [stops[0].id] + [stops[index + 1].id for index in indexes]
    duration = str(route.get("duration") or "").rstrip("s")
    # Round trip: leg i drives from ordered[i] to ordered[i + 1]; the final leg (back to start) is dropped.
    legs = [
        RouteLeg(request_id=ordered[i + 1], distance_meters=leg.get("distanceMeters"), duration_seconds=parse_seconds(leg.get("duration"))).model_dump()
        for i, leg in enumerate((route.get("legs") or [])[: len(ordered) - 1])
    ]
    await save_order(
        technician["id"],
        payload.date,
        ordered,
        optimized=True,
        distance_meters=route.get("distanceMeters"),
        duration_seconds=int(duration) if duration.isdigit() else None,
        legs=legs,
    )
    return await load_day(technician, payload.date)
