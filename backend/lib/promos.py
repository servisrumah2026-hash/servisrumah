"""Seasonal promo codes (super admin) + personal win-back codes for loyal customers who went quiet."""

import secrets
import uuid
from datetime import datetime, timedelta, timezone

from lib.dates import today_iso
from lib.db import db
from models.payment import AppliedPromo, PromoCheck, PromoCode, PublicPromo

WINBACK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def normalise_code(code: str) -> str:
    return code.strip().upper()


def promo_amount(promo: AppliedPromo | None, total: int) -> int:
    if promo is None:
        return 0
    return round(total * promo.value / 100) if promo.kind == "percent" else min(promo.value, total)


def _redeemable(promo: PromoCode, today: str) -> str | None:
    """None when usable, else the customer-facing reason."""
    if not promo.active:
        return "Kode promo sudah tidak aktif"
    if today < promo.starts_on:
        return f"Kode promo berlaku mulai {promo.starts_on}"
    if today > promo.ends_on:
        return "Kode promo sudah berakhir"
    if promo.max_uses is not None and promo.used >= promo.max_uses:
        return "Kuota kode promo sudah habis" if promo.phone_key is None else "Kode promo pribadi ini sudah dipakai"
    return None


async def check_promo(code: str, phone: str = "") -> PromoCheck:
    from lib.payments import phone_key  # local import avoids a cycle

    document = await db.promo_codes.find_one({"code": normalise_code(code)})
    if document is None:
        return PromoCheck(valid=False, message="Kode promo tidak ditemukan")
    promo = PromoCode(**document)
    reason = _redeemable(promo, today_iso("Asia/Jakarta"))
    if reason:
        return PromoCheck(valid=False, message=reason)
    if promo.phone_key and phone_key(phone) != promo.phone_key:
        return PromoCheck(valid=False, message="Kode ini khusus untuk nomor telepon penerimanya")
    label = f"{promo.value}%" if promo.kind == "percent" else "Rp " + f"{promo.value:,}".replace(",", ".")
    return PromoCheck(valid=True, message=f"Diskon {label} dari total perbaikan" + (f" · {promo.description}" if promo.description else ""),
                      promo=AppliedPromo(code=promo.code, kind=promo.kind, value=promo.value))


async def redeem_promo(code: str, phone: str) -> AppliedPromo:
    """Validate and atomically take one use; raises ValueError with a customer-facing message."""
    check = await check_promo(code, phone)
    if not check.valid or check.promo is None:
        raise ValueError(check.message)
    query: dict = {"code": check.promo.code, "active": True}
    document = await db.promo_codes.find_one(query)
    if document and document.get("max_uses") is not None:
        query["used"] = {"$lt": document["max_uses"]}
    result = await db.promo_codes.update_one(query, {"$inc": {"used": 1}})
    if result.modified_count == 0:
        raise ValueError("Kuota kode promo sudah habis")
    return check.promo


async def public_promos() -> list[PublicPromo]:
    today = today_iso("Asia/Jakarta")
    documents = await db.promo_codes.find({"phone_key": None, "active": True, "starts_on": {"$lte": today}, "ends_on": {"$gte": today}}).to_list(50)
    promos = [PromoCode(**document) for document in documents]
    usable = [promo for promo in promos if _redeemable(promo, today) is None]
    usable.sort(key=lambda promo: promo.ends_on)
    return [PublicPromo(code=p.code, kind=p.kind, value=p.value, description=p.description, ends_on=p.ends_on,
                        remaining=None if p.max_uses is None else p.max_uses - p.used) for p in usable]


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


async def winback_candidates(only_keys: set[str] | None = None) -> list[dict]:
    """Loyal phone numbers whose last order is older than `winback_days`.
    Each item: key, name, phone, latest (request doc), last_order, completed, promo (open win-back code for this idle period or None)."""
    from lib.payments import get_settings, phone_key

    settings = await get_settings()
    idle_since = datetime.now(timezone.utc) - timedelta(days=settings.winback_days)
    import re

    query = {"$or": [{"phone": {"$regex": re.escape(key[-4:])}} for key in only_keys]} if only_keys else {}
    if only_keys is not None and not only_keys:
        return []
    documents = await db.service_requests.find(query, {"_id": 0, "id": 1, "phone": 1, "customer_name": 1, "created_at": 1, "status": 1, "is_free": 1}).to_list(20000)
    groups: dict[str, dict] = {}
    for document in documents:
        key = phone_key(document.get("phone", ""))
        if len(key) < 8 or (only_keys is not None and key not in only_keys):
            continue
        group = groups.setdefault(key, {"key": key, "latest": document, "completed": 0})
        if _aware(document["created_at"]) > _aware(group["latest"]["created_at"]):
            group["latest"] = document
        if document.get("status") == "completed" and not document.get("is_free"):
            group["completed"] += 1
    result = []
    for group in groups.values():
        last_order = _aware(group["latest"]["created_at"])
        if group["completed"] < settings.loyalty_threshold or last_order > idle_since:
            continue
        promo = await db.promo_codes.find_one({"phone_key": group["key"], "origin": "winback", "created_at": {"$gt": max(last_order, idle_since)}})
        result.append({**group, "name": group["latest"]["customer_name"], "phone": group["latest"]["phone"], "last_order": last_order,
                       "promo": PromoCode(**promo) if promo else None})
    result.sort(key=lambda item: item["last_order"])
    return result


async def issue_winback(candidate: dict) -> PromoCode:
    """Return the candidate's open code, or create one + its in-app notification."""
    from lib.payments import get_settings
    from lib.service_requests import find_request_or_404, notify

    if candidate["promo"] is not None:
        return candidate["promo"]
    settings = await get_settings()
    today = today_iso("Asia/Jakarta")
    ends = (datetime.fromisoformat(today) + timedelta(days=settings.winback_valid_days)).strftime("%Y-%m-%d")
    code = "KANGEN-" + "".join(secrets.choice(WINBACK_ALPHABET) for _ in range(5))
    promo = PromoCode(id=str(uuid.uuid4()), code=code, kind="percent", value=settings.winback_percent,
                      description="Hadiah kangen untuk pelanggan setia", starts_on=today, ends_on=ends, max_uses=1,
                      phone_key=candidate["key"], origin="winback", customer_name=candidate["name"])
    await db.promo_codes.insert_one(promo.model_dump())
    request = await find_request_or_404(candidate["latest"]["id"])
    first_name = request.customer_name.split(" ")[0]
    await notify(request, "Hadiah kangen untuk Anda",
                 f"Halo {first_name}, sudah lama tidak servis! Pakai kode {code} untuk diskon {promo.value}% dari total perbaikan. Berlaku sampai {ends}, khusus nomor Anda.",
                 kind="promo", promo_code=code)
    candidate["promo"] = promo
    return promo


async def ensure_winback_promos(ids: list[str]) -> None:
    """Lazy, idempotent: loyal numbers on this device that went quiet get one personal code per idle period."""
    from lib.payments import get_settings, phone_key

    if not ids or not (await get_settings()).winback_enabled:
        return
    documents = await db.service_requests.find({"id": {"$in": ids}}, {"phone": 1}).to_list(200)
    keys = {phone_key(document.get("phone", "")) for document in documents}
    for candidate in await winback_candidates(keys):
        if candidate["promo"] is None:
            await issue_winback(candidate)
