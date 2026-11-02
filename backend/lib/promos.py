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


async def ensure_winback_promos(ids: list[str]) -> None:
    """Lazy, idempotent: loyal phone numbers on this device whose last order is older than `winback_days`
    get one personal single-use code (at most once per idle period), delivered as an in-app notification."""
    from lib.payments import get_settings, loyalty_for, phone_key
    from lib.service_requests import normalise_request, notify

    settings = await get_settings()
    if not settings.winback_enabled or not ids:
        return
    now = datetime.now(timezone.utc)
    idle_since = now - timedelta(days=settings.winback_days)
    documents = await db.service_requests.find({"id": {"$in": ids}}).to_list(200)
    by_phone: dict[str, dict] = {}
    for document in documents:
        key = phone_key(document.get("phone", ""))
        if len(key) >= 8 and (key not in by_phone or document["created_at"] > by_phone[key]["created_at"]):
            by_phone[key] = document
    for key, latest_on_device in by_phone.items():
        candidates = await db.service_requests.find({"phone": {"$regex": key[-4:]}}, {"phone": 1, "created_at": 1}).to_list(2000)
        last_order = max((d["created_at"] for d in candidates if phone_key(d["phone"]) == key), default=None)
        if last_order is None:
            continue
        last_order = last_order if last_order.tzinfo else last_order.replace(tzinfo=timezone.utc)
        if last_order > idle_since:
            continue
        if await db.promo_codes.find_one({"phone_key": key, "origin": "winback", "created_at": {"$gt": max(last_order, idle_since)}}):
            continue
        loyalty = await loyalty_for(latest_on_device["phone"])
        if not loyalty.eligible:
            continue
        today = today_iso("Asia/Jakarta")
        ends = (datetime.fromisoformat(today) + timedelta(days=settings.winback_valid_days)).strftime("%Y-%m-%d")
        code = "KANGEN-" + "".join(secrets.choice(WINBACK_ALPHABET) for _ in range(5))
        request = normalise_request(latest_on_device)
        promo = PromoCode(id=str(uuid.uuid4()), code=code, kind="percent", value=settings.winback_percent,
                          description="Hadiah kangen untuk pelanggan setia", starts_on=today, ends_on=ends, max_uses=1,
                          phone_key=key, origin="winback", customer_name=request.customer_name)
        await db.promo_codes.insert_one(promo.model_dump())
        first_name = request.customer_name.split(" ")[0]
        await notify(request, "Hadiah kangen untuk Anda",
                     f"Halo {first_name}, sudah lama tidak servis! Pakai kode {code} untuk diskon {settings.winback_percent}% dari total perbaikan. Berlaku sampai {ends}, khusus nomor Anda.",
                     kind="promo", promo_code=code)
