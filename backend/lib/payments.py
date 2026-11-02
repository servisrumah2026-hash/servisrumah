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
from models.payment import DEFAULT_VISIT_FEE, PaymentInvoice, PaymentMode
from models.service import ServiceRequest

logger = logging.getLogger(__name__)
XENDIT_API = "https://api.xendit.co"
INVOICE_DURATION = timedelta(hours=24)


def payment_mode() -> PaymentMode:
    return "xendit" if os.environ.get("XENDIT_SECRET_KEY", "").strip() else "simulasi"


async def get_visit_fee() -> int:
    document = await db.settings.find_one({"key": "payment"}) or {}
    return int(document.get("visit_fee", DEFAULT_VISIT_FEE))


def _app_url() -> str:
    return os.environ.get("APP_URL", "").rstrip("/")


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
    amount = current.payment.visit.amount if kind == "visit" and current.payment and current.payment.visit else 0
    if kind == "visit":
        if current.status == "awaiting_payment":
            await apply_status(current, "pending", note=f"Biaya kunjungan Rp {amount:,}".replace(",", ".") + " dibayar")
    else:
        await notify(current, "Pelunasan diterima", f"Terima kasih! Tagihan {current.request_code} sudah lunas.")
    return True


async def mark_expired(request_id: str, kind: str) -> None:
    await db.service_requests.update_one(
        {"id": request_id, f"payment.{kind}.status": "pending"}, {"$set": {f"payment.{kind}.status": "expired"}}
    )
