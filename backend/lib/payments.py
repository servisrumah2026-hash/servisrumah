"""Xendit Invoice API wrapper + the single, idempotent "mark paid" transition.

When XENDIT_SECRET_KEY is not configured the app runs in SIMULATION mode: invoices point at an
in-app mock checkout page instead of Xendit. Adding the key switches to real Xendit with no code change.
"""

import logging
import os
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException

from lib.db import db
import re

from models.payment import DEFAULT_VISIT_FEE, LoyaltyStatus, PaymentInvoice, PaymentMode, PaymentSettings
from models.service import ServiceRequest

logger = logging.getLogger(__name__)
XENDIT_API = "https://api.xendit.co"
INVOICE_DURATION = timedelta(hours=24)


def payment_mode() -> PaymentMode:
    return "xendit" if os.environ.get("XENDIT_SECRET_KEY", "").strip() else "simulasi"


async def get_settings() -> PaymentSettings:
    document = await db.settings.find_one({"key": "payment"}) or {}
    return PaymentSettings(**{"visit_fee": DEFAULT_VISIT_FEE, **{k: v for k, v in document.items() if k in PaymentSettings.model_fields}})


async def get_visit_fee() -> int:
    return (await get_settings()).visit_fee


def phone_key(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    return "0" + digits[2:] if digits.startswith("62") else digits


async def loyalty_for(phone: str) -> LoyaltyStatus:
    """Loyal = at least `loyalty_threshold` completed paid (non-free) visits on the same phone number."""
    settings = await get_settings()
    key = phone_key(phone)
    completed = 0
    if len(key) >= 8:
        candidates = await db.service_requests.find(
            {"status": "completed", "is_free": {"$ne": True}, "phone": {"$regex": re.escape(key[-4:])}}, {"phone": 1}
        ).to_list(2000)
        completed = sum(phone_key(document["phone"]) == key for document in candidates)
    return LoyaltyStatus(eligible=completed >= settings.loyalty_threshold, completed=completed, threshold=settings.loyalty_threshold,
                         percent=settings.loyalty_percent, free_visit=settings.loyalty_free_visit)


async def xendit_refund(invoice: PaymentInvoice, reference: str) -> dict:
    """Full refund of a paid Xendit invoice. Raises a readable 4xx/5xx when Xendit refuses (e.g. VA channels)."""
    if invoice.mode != "xendit" or not invoice.invoice_id or payment_mode() != "xendit":
        raise HTTPException(status_code=400, detail="Pengembalian otomatis hanya untuk pembayaran lewat Xendit. Gunakan catat manual.")
    payload = {"invoice_id": invoice.invoice_id, "amount": invoice.amount, "currency": "IDR", "reason": "CANCELLATION", "reference_id": reference}
    try:
        async with httpx.AsyncClient(base_url=XENDIT_API, auth=(os.environ["XENDIT_SECRET_KEY"], ""), timeout=20) as client:
            response = await client.post("/refunds", json=payload, headers={"IDEMPOTENCY-KEY": reference})
    except httpx.HTTPError as exc:
        logger.error("xendit refund: %s", exc)
        raise HTTPException(status_code=502, detail="Xendit sedang tidak dapat dihubungi. Coba lagi sebentar.")
    data = response.json() if response.headers.get("content-type", "").startswith("application/json") else {}
    if response.is_error:
        code = str(data.get("error_code", response.status_code))
        logger.error("xendit refund %s: %s", response.status_code, code)
        if code == "REFUND_NOT_SUPPORTED":
            raise HTTPException(status_code=400, detail="Metode pembayaran ini tidak mendukung pengembalian otomatis. Transfer manual lalu catat di sini.")
        raise HTTPException(status_code=400, detail=f"Xendit menolak pengembalian ({code}). Transfer manual lalu catat di sini.")
    return data


def _app_url() -> str:
    from lib.site import public_site_url

    return public_site_url()


def _aware(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _parse(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def is_expired(invoice: PaymentInvoice) -> bool:
    expires = _aware(invoice.expires_at)
    return invoice.status == "expired" or (invoice.status == "pending" and expires is not None and expires < datetime.now(timezone.utc))


async def create_invoice(request: ServiceRequest, kind: str, amount: int, attempt: int) -> PaymentInvoice:
    external_id = f"sr-{request.id}-{kind}-v{attempt}"
    label = "Biaya kunjungan" if kind == "visit" else "Pelunasan servis"
    return_url = f"{_app_url()}/pembayaran?request_id={request.id}&kind={kind}"
    if payment_mode() == "simulasi":
        return PaymentInvoice(
            kind=kind, external_id=external_id, invoice_url=f"/bayar-simulasi/{request.id}/{kind}", amount=amount,
            mode="simulasi", expires_at=datetime.now(timezone.utc) + INVOICE_DURATION,
        )
    payload = {
        "external_id": external_id,
        "amount": amount,
        "currency": "IDR",
        "description": f"{label} {request.request_code} · {request.category_name}",
        "invoice_duration": int(INVOICE_DURATION.total_seconds()),
        "customer": {"given_names": request.customer_name, "mobile_number": request.phone},
        "success_redirect_url": f"{return_url}&result=success",
        "failure_redirect_url": f"{return_url}&result=failure",
        "items": [{"name": f"{label} {request.request_code}", "quantity": 1, "price": amount}],
    }
    try:
        async with httpx.AsyncClient(base_url=XENDIT_API, auth=(os.environ["XENDIT_SECRET_KEY"], ""), timeout=20) as client:
            response = await client.post("/v2/invoices", json=payload)
    except httpx.HTTPError as exc:
        logger.error("xendit create invoice: %s", exc)
        raise HTTPException(status_code=502, detail="Layanan pembayaran sedang tidak dapat dihubungi. Coba lagi sebentar.")
    if response.is_error:
        logger.error("xendit create invoice %s: %s", response.status_code, response.text[:300])
        raise HTTPException(status_code=502, detail="Tagihan pembayaran gagal dibuat. Coba lagi sebentar.")
    data = response.json()
    return PaymentInvoice(
        kind=kind, external_id=external_id, invoice_id=data["id"], invoice_url=data["invoice_url"], amount=amount,
        mode="xendit", expires_at=_parse(data.get("expiry_date")) or datetime.now(timezone.utc) + INVOICE_DURATION,
    )


async def fetch_xendit_status(invoice: PaymentInvoice) -> tuple[str, str, datetime | None] | None:
    """Server-side fallback when a webhook is late: returns (status, method, paid_at)."""
    if invoice.mode != "xendit" or not invoice.invoice_id or payment_mode() != "xendit":
        return None
    try:
        async with httpx.AsyncClient(base_url=XENDIT_API, auth=(os.environ["XENDIT_SECRET_KEY"], ""), timeout=15) as client:
            response = await client.get(f"/v2/invoices/{invoice.invoice_id}")
    except httpx.HTTPError as exc:
        logger.error("xendit get invoice: %s", exc)
        return None
    if response.is_error:
        logger.error("xendit get invoice %s: %s", response.status_code, response.text[:300])
        return None
    data = response.json()
    status = str(data.get("status", "PENDING")).upper()
    method = str(data.get("payment_channel") or data.get("payment_method") or "")
    return status, method, _parse(data.get("paid_at"))


async def mark_paid(request_id: str, kind: str, method: str, paid_at: datetime | None = None) -> bool:
    """Idempotent: only the first PAID event flips state and moves the order forward."""
    from lib.service_requests import apply_status, find_request_or_404, notify  # local import avoids a cycle

    when = paid_at or datetime.now(timezone.utc)
    update: dict = {f"payment.{kind}.status": "paid", f"payment.{kind}.method": method, f"payment.{kind}.paid_at": when}
    if kind == "visit":
        update["payment.fee_outcome"] = "held"
    result = await db.service_requests.update_one(
        {"id": request_id, f"payment.{kind}": {"$ne": None}, f"payment.{kind}.status": {"$ne": "paid"}}, {"$set": update}
    )
    if result.modified_count == 0:
        return False
    current = await find_request_or_404(request_id)
    invoice = getattr(current.payment, kind) if current.payment else None
    amount = invoice.amount if invoice else 0
    rupiah = "Rp " + f"{amount:,}".replace(",", ".")
    if kind == "visit" and current.status == "awaiting_payment":
        current = await apply_status(current, "pending", note=f"Biaya kunjungan {rupiah} dibayar")
        from lib.auto_assign import auto_assign

        await auto_assign(current.id)
        current = await find_request_or_404(current.id)
    label = "biaya kunjungan" if kind == "visit" else "pelunasan"
    via = f" via {method}" if method else ""
    await notify(current, f"Kuitansi {label}", f"Pembayaran {label} {rupiah} untuk {current.request_code} diterima{via}. Unduh kuitansi untuk arsip Anda.",
                 kind="receipt", payment_kind=kind)
    from lib.email import send_in_background

    send_in_background(current.id, f"receipt_{kind}")
    from lib.wa_notify import spawn_staff

    spawn_staff(current.id, "op_payment", {"nominal": rupiah, "jenis": label + via})
    return True


async def mark_expired(request_id: str, kind: str) -> None:
    await db.service_requests.update_one(
        {"id": request_id, f"payment.{kind}.status": "pending"}, {"$set": {f"payment.{kind}.status": "expired"}}
    )
