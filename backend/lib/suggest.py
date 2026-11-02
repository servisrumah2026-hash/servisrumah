"""Rank technicians for one visit: skill match, free capacity in that slot, and distance."""

import math

from lib.db import db
from lib.geocode import geocode
from models.service import CLOSED_STATUSES, DEFAULT_MAX_PER_SLOT, ServiceRequest, TechnicianSuggestion

GENERALIST_WORDS = ("lainnya", "umum", "semua")


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def skill_of(specialty: str, category: str) -> str:
    spec, cat = specialty.lower(), category.lower()
    spec_words = set(spec.replace("&", " ").replace(",", " ").split())
    if any(word in spec_words or (len(word) > 3 and word in spec) for word in cat.replace("&", " ").split() if len(word) >= 2):
        return "match"
    return "general" if any(word in spec for word in GENERALIST_WORDS) else "none"


async def _point_of(document: dict, allow_lookup: bool) -> tuple[float, float] | None:
    shared = document.get("customer_location")
    if shared:
        return shared["lat"], shared["lng"]
    if allow_lookup:
        lat, lng, _ = await geocode(document["address"])
    else:  # cache only — never fan out external lookups while ranking
        cached = await db.geocodes.find_one({"address": " ".join(document["address"].lower().split())})
        lat, lng = (cached or {}).get("lat"), (cached or {}).get("lng")
    return (lat, lng) if lat is not None and lng is not None else None


async def suggest_technicians(request: ServiceRequest) -> list[TechnicianSuggestion]:
    target = await _point_of(request.model_dump(), allow_lookup=True)
    from lib.performance import completion_rates

    from lib.leaves import on_leave_ids

    off = await on_leave_ids(request.preferred_date)
    technicians = [t for t in await db.technicians.find({"active": {"$ne": False}}).to_list(200) if t["id"] not in off]
    reliability = await completion_rates()
    suggestions = []
    for tech in technicians:
        skill = skill_of(tech.get("specialty", ""), request.category_name)
        limit = tech.get("max_per_slot", DEFAULT_MAX_PER_SLOT)
        taken = await db.service_requests.count_documents({"technician_id": tech["id"], "preferred_date": request.preferred_date, "time_slot": request.time_slot,
                                                           "status": {"$nin": sorted(CLOSED_STATUSES)}, "id": {"$ne": request.id}})
        distance, source = None, ""
        if target:
            live = await db.service_requests.find_one({"technician_id": tech["id"], "status": "on_the_way", "live_eta.lat": {"$exists": True}})
            if live:
                distance, source = _km(target, (live["live_eta"]["lat"], live["live_eta"]["lng"])), "posisi langsung"
            else:
                same_day = await db.service_requests.find({"technician_id": tech["id"], "preferred_date": request.preferred_date, "id": {"$ne": request.id},
                                                           "status": {"$nin": sorted(CLOSED_STATUSES)}}).to_list(20)
                points = [p for p in [await _point_of(d, allow_lookup=False) for d in same_day] if p]
                if points:
                    distance, source = min(_km(target, p) for p in points), "kunjungan lain hari itu"
        skill_score = {"match": 50, "general": 25, "none": 0}[skill]
        free = max(limit - taken, 0)
        capacity_score = 30 * free / limit if limit else 0
        distance_score = 10 if distance is None else 20 * max(0.0, 1 - distance / 25)
        rate, closed = reliability.get(tech["id"], (None, 0))
        reliability_score = 10 * rate if rate is not None and closed >= 3 else 5
        score = round(skill_score + capacity_score * 0.9 + distance_score * 0.75 + reliability_score - (40 if free == 0 else 0))
        reasons = [{"match": f"Ahli {tech.get('specialty', '')}", "general": "Teknisi umum", "none": "Bukan keahlian utama"}[skill],
                   "Slot penuh" if free == 0 else f"Sisa {free} dari {limit} di slot ini"]
        if rate is not None and closed >= 3:
            reasons.append(f"Selesai {round(rate * 100)}% dari {closed} pekerjaan")
        if distance is not None:
            reasons.append(f"± {distance:.1f} km ({source})")
        suggestions.append(TechnicianSuggestion(technician_id=tech["id"], name=tech["name"], specialty=tech.get("specialty", ""), score=max(0, min(100, score)),
                                                skill_match=skill, slot_taken=taken, slot_limit=limit,
                                                distance_km=round(distance, 1) if distance is not None else None, distance_from=source, reasons=reasons))
    suggestions.sort(key=lambda s: (-s.score, s.distance_km if s.distance_km is not None else 999))
    return suggestions
