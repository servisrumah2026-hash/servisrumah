"""Seasonal promo codes created by the super admin and typed by customers at booking."""

from lib.dates import today_iso
from lib.db import db
from models.payment import AppliedPromo, PromoCheck, PromoCode


def normalise_code(code: str) -> str:
    return code.strip().upper()


def promo_amount(promo: AppliedPromo | None, total: int) -> int:
    if promo is None:
        return 0
    return round(total * promo.value / 100) if promo.kind == "percent" else min(promo.value, total)


async def check_promo(code: str) -> PromoCheck:
    clean = normalise_code(code)
    document = await db.promo_codes.find_one({"code": clean})
    if document is None:
        return PromoCheck(valid=False, message="Kode promo tidak ditemukan")
    promo = PromoCode(**document)
    today = today_iso("Asia/Jakarta")
    if not promo.active:
        return PromoCheck(valid=False, message="Kode promo sudah tidak aktif")
    if today < promo.starts_on:
        return PromoCheck(valid=False, message=f"Kode promo berlaku mulai {promo.starts_on}")
    if today > promo.ends_on:
        return PromoCheck(valid=False, message="Kode promo sudah berakhir")
    if promo.max_uses is not None and promo.used >= promo.max_uses:
        return PromoCheck(valid=False, message="Kuota kode promo sudah habis")
    label = f"{promo.value}%" if promo.kind == "percent" else "Rp " + f"{promo.value:,}".replace(",", ".")
    return PromoCheck(valid=True, message=f"Diskon {label} dari total perbaikan" + (f" · {promo.description}" if promo.description else ""),
                      promo=AppliedPromo(code=promo.code, kind=promo.kind, value=promo.value))


async def redeem_promo(code: str) -> AppliedPromo:
    """Validate and atomically take one use; raises ValueError with a customer-facing message."""
    check = await check_promo(code)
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
