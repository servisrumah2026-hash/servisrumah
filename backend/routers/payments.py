"""Customer payment flow (no login: the request id stored on the device is the capability) + Xendit webhook."""

import hmac
import logging
import os

from fastapi import APIRouter, Depends, Header, HTTPException, Request

from lib.auth import get_current_user
from lib.db import db
from lib.payments import create_invoice, fetch_xendit_status, is_expired, mark_expired, mark_paid, payment_mode, get_visit_fee
from lib.service_requests import apply_status, find_request_or_404, notify
from models.payment import (
    Estimate,
    EstimateCreate,
    EstimateDecision,
    PaymentCheckout,
    PaymentConfig,
    PaymentKind,
    SimulatedPayment,
)
from models.service import ServiceRequest, utcnow

router = APIRouter(tags=["payments"])
logger = logging.getLogger(__name__)
ESTIMATE_STATUSES = {"assigned", "on_the_way", "in_progress"}


def rupiah(value: int) -> str:
    return "Rp " + f"{value:,}".replace(",", ".")


def _customer_view(request: ServiceRequest) -> ServiceRequest:
    from routers.services import public_view  # shared customer-safe projection

    return public_view(request)


@router.get("/payments/config", response_model=PaymentConfig)
async def payment_config() -> PaymentConfig:
    return PaymentConfig(visit_fee=await get_visit_fee(), mode=payment_mode())


def _amount_for(request: ServiceRequest, kind: str) -> int:
    payment = request.payment
    if payment is None:
        raise HTTPException(status_code=400, detail="Pesanan ini tidak memerlukan pembayaran")
    if kind == "visit":
        if request.status != "awaiting_payment" and (payment.visit is None or payment.visit.status != "paid"):
            raise HTTPException(status_code=400, detail="Pesanan ini tidak lagi menunggu pembayaran")
        return payment.visit_fee
    if payment.estimate is None or payment.estimate.decision != "approved":
        raise HTTPException(status_code=400, detail="Setujui rincian biaya terlebih dahulu")
    if not payment.balance_due:
        raise HTTPException(status_code=400, detail="Tidak ada sisa tagihan")
    return payment.balance_due


@router.post("/service-requests/{request_id}/payments/{kind}/checkout", response_model=PaymentCheckout)
async def checkout(request_id: str, kind: PaymentKind) -> PaymentCheckout:
    current = await find_request_or_404(request_id)
    if current.status == "cancelled":
        raise HTTPException(status_code=400, detail="Pesanan ini sudah dibatalkan")
    amount = _amount_for(current, kind)
    existing = getattr(current.payment, kind)
    if existing is not None:
        if existing.status == "paid":
            raise HTTPException(status_code=409, detail="Tagihan ini sudah lunas")
        if existing.status == "pending" and not is_expired(existing) and existing.mode == payment_mode() and existing.amount == amount:
            return PaymentCheckout(invoice_url=existing.invoice_url, amount=existing.amount, status="pending", mode=existing.mode)
    attempt = current.payment.attempts + 1
    invoice = await create_invoice(current, kind, amount, attempt)
    result = await db.service_requests.update_one(
        {"id": request_id, f"payment.{kind}.status": {"$ne": "paid"}},
        {"$set": {f"payment.{kind}": invoice.model_dump(), "payment.attempts": attempt, "updated_at": utcnow()}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=409, detail="Tagihan ini sudah lunas")
    return PaymentCheckout(invoice_url=invoice.invoice_url, amount=amount, status="pending", mode=invoice.mode)


@router.post("/service-requests/{request_id}/payments/{kind}/refresh", response_model=ServiceRequest)
async def refresh_payment(request_id: str, kind: PaymentKind) -> ServiceRequest:
    """Return page polls this; never trusts the redirect — asks Xendit server-side instead."""
    current = await find_request_or_404(request_id)
    invoice = getattr(current.payment, kind) if current.payment else None
    if invoice is not None and invoice.status == "pending":
        remote = await fetch_xendit_status(invoice)
        if remote and remote[0] in {"PAID", "SETTLED"}:
            await mark_paid(request_id, kind, remote[1], remote[2])
        elif (remote and remote[0] == "EXPIRED") or is_expired(invoice):
            await mark_expired(request_id, kind)
    return _customer_view(await find_request_or_404(request_id))


@router.post("/payments/simulate/{request_id}/{kind}", response_model=ServiceRequest)
async def simulate_payment(request_id: str, kind: PaymentKind, payload: SimulatedPayment) -> ServiceRequest:
    """MOCK checkout — only works while no Xendit key is configured."""
    if payment_mode() != "simulasi":
        raise HTTPException(status_code=403, detail="Mode simulasi nonaktif: pembayaran memakai Xendit")
    current = await find_request_or_404(request_id)
    invoice = getattr(current.payment, kind) if current.payment else None
    if invoice is None or invoice.mode != "simulasi":
        raise HTTPException(status_code=404, detail="Tagihan simulasi tidak ditemukan")
    if is_expired(invoice):
        await mark_expired(request_id, kind)
        raise HTTPException(status_code=410, detail="Tagihan sudah kedaluwarsa, buat tagihan baru")
    await mark_paid(request_id, kind, f"{payload.method} (simulasi)")
    return _customer_view(await find_request_or_404(request_id))


@router.post("/payments/xendit/webhook")
async def xendit_webhook(request: Request, x_callback_token: str | None = Header(default=None)) -> dict[str, bool]:
    expected = os.environ.get("XENDIT_CALLBACK_TOKEN", "")
    if not expected or not x_callback_token or not hmac.compare_digest(x_callback_token, expected):
        raise HTTPException(status_code=401, detail="Invalid callback token")
    event = await request.json()
    external_id = str(event.get("external_id", ""))
    status = str(event.get("status", "")).upper()
    document = await db.service_requests.find_one(
        {"$or": [{"payment.visit.external_id": external_id}, {"payment.balance.external_id": external_id}]}
    )
    if document is None:
        logger.warning("xendit webhook: unknown external_id %s", external_id)
        return {"ok": True}
    kind = "visit" if (document.get("payment", {}).get("visit") or {}).get("external_id") == external_id else "balance"
    invoice = document["payment"][kind]
    if int(event.get("paid_amount") or event.get("amount") or -1) != int(invoice["amount"]):
        logger.error("xendit webhook: amount mismatch for %s", external_id)
        raise HTTPException(status_code=400, detail="Amount mismatch")
    if status in {"PAID", "SETTLED"}:
        from lib.payments import _parse

        await mark_paid(document["id"], kind, str(event.get("payment_channel") or event.get("payment_method") or ""), _parse(event.get("paid_at")))
    elif status == "EXPIRED":
        await mark_expired(document["id"], kind)
    return {"ok": True}


@router.post("/service-requests/{request_id}/estimate/decision", response_model=ServiceRequest)
async def decide_estimate(request_id: str, payload: EstimateDecision) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    payment = current.payment
    if payment is None or payment.estimate is None:
        raise HTTPException(status_code=400, detail="Belum ada rincian biaya dari teknisi")
    if payment.estimate.decision != "pending":
        raise HTTPException(status_code=409, detail="Rincian biaya ini sudah diputuskan")
    now = utcnow()
    if payload.approve:
        balance_due = max(payment.estimate.total - payment.visit_fee, 0)
        result = await db.service_requests.update_one(
            {"id": request_id, "payment.estimate.decision": "pending"},
            {"$set": {"payment.estimate.decision": "approved", "payment.estimate.decided_at": now,
                      "payment.fee_outcome": "credited", "payment.balance_due": balance_due, "updated_at": now}},
        )
        if result.modified_count == 0:
            raise HTTPException(status_code=409, detail="Rincian biaya ini sudah diputuskan")
        refreshed = await find_request_or_404(request_id)
        await notify(refreshed, "Perbaikan disetujui",
                     f"Biaya kunjungan {rupiah(payment.visit_fee)} dipotong dari total {rupiah(payment.estimate.total)}. "
                     + (f"Sisa tagihan {rupiah(balance_due)} bisa dibayar dari aplikasi." if balance_due else "Tidak ada sisa tagihan."))
        return _customer_view(refreshed)
    reason = payload.reason.strip()
    result = await db.service_requests.update_one(
        {"id": request_id, "payment.estimate.decision": "pending"},
        {"$set": {"payment.estimate.decision": "declined", "payment.estimate.decided_at": now,
                  "payment.estimate.decline_reason": reason, "payment.fee_outcome": "forfeited"}},
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=409, detail="Rincian biaya ini sudah diputuskan")
    refreshed = await find_request_or_404(request_id)
    await apply_status(refreshed, "cancelled",
                       note=f"Pelanggan tidak melanjutkan perbaikan{f': {reason}' if reason else ''}. Biaya kunjungan menjadi pengganti transport.")
    return _customer_view(await find_request_or_404(request_id))


@router.post("/technician/requests/{request_id}/estimate", response_model=ServiceRequest)
async def send_estimate(request_id: str, payload: EstimateCreate, user: dict = Depends(get_current_user)) -> ServiceRequest:
    from routers.technician import find_scoped_or_404

    current = await find_scoped_or_404(request_id, user)
    payment = current.payment
    if payment is None:
        raise HTTPException(status_code=400, detail="Pesanan gratis tidak memerlukan rincian biaya")
    if payment.visit is None or payment.visit.status != "paid":
        raise HTTPException(status_code=400, detail="Biaya kunjungan belum dibayar")
    if current.status not in ESTIMATE_STATUSES:
        raise HTTPException(status_code=400, detail="Rincian biaya dikirim setelah teknisi ditugaskan dan sebelum servis selesai")
    if payment.estimate is not None and payment.estimate.decision != "pending":
        raise HTTPException(status_code=409, detail="Pelanggan sudah memutuskan rincian biaya ini")
    items = [item.model_copy(update={"name": item.name.strip()}) for item in payload.items]
    estimate = Estimate(items=items, total=sum(item.amount for item in items), note=payload.note.strip(), sent_by_name=user["name"])
    if estimate.total <= 0:
        raise HTTPException(status_code=400, detail="Total biaya harus lebih dari 0")
    await db.service_requests.update_one({"id": request_id}, {"$set": {"payment.estimate": estimate.model_dump(), "updated_at": utcnow()}})
    refreshed = await find_request_or_404(request_id)
    revised = payment.estimate is not None
    await notify(refreshed, "Rincian biaya diperbarui" if revised else "Rincian biaya dari teknisi",
                 f"Total {rupiah(estimate.total)}, dipotong biaya kunjungan {rupiah(payment.visit_fee)} bila Anda setuju. Buka pesanan untuk menyetujui atau menolak.")
    return refreshed
