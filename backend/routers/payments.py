"""Customer payment flow (no login: the request id stored on the device is the capability) + Xendit webhook."""

import hmac
import logging
import os

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response

from lib.auth import get_current_user
from lib.db import db
from lib.proof_pdf import build_receipt_pdf
from lib.promos import check_promo, promo_amount, public_promos
from lib.payments import create_invoice, fetch_xendit_status, is_expired, loyalty_for, mark_expired, mark_paid, payment_mode, get_visit_fee
from lib.service_requests import apply_status, find_request_or_404, notify
from models.payment import (
    Estimate,
    EstimateCreate,
    EstimateDecision,
    LoyaltyStatus,
    PromoCheck,
    PublicPromo,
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


@router.get("/payments/loyalty", response_model=LoyaltyStatus)
async def loyalty_status(phone: str = Query(min_length=8, max_length=25)) -> LoyaltyStatus:
    return await loyalty_for(phone)


@router.get("/payments/promo", response_model=PromoCheck)
async def promo_check(code: str = Query(min_length=1, max_length=20), phone: str = Query(default="", max_length=25)) -> PromoCheck:
    return await check_promo(code, phone)


@router.get("/payments/promos/active", response_model=list[PublicPromo])
async def active_promos() -> list[PublicPromo]:
    return await public_promos()


def _amount_for(request: ServiceRequest, kind: str) -> int:
    payment = request.payment
    if payment is None:
        raise HTTPException(status_code=400, detail="Pesanan ini tidak memerlukan pembayaran")
    if kind == "visit":
        if payment.visit_fee <= 0:
            raise HTTPException(status_code=400, detail="Biaya kunjungan pesanan ini gratis")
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


@router.get("/service-requests/{request_id}/receipt/{kind}.pdf")
async def payment_receipt(request_id: str, kind: PaymentKind, download: bool = Query(default=False)) -> Response:
    current = await find_request_or_404(request_id)
    invoice = getattr(current.payment, kind) if current.payment else None
    if invoice is None or invoice.status != "paid":
        raise HTTPException(status_code=400, detail="Kuitansi tersedia setelah pembayaran lunas")
    pdf = await build_receipt_pdf(current, kind)
    disposition = "attachment" if download else "inline"
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'{disposition}; filename="kuitansi-{current.request_code}-{kind}.pdf"'})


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
    if str(event.get("event", "")).startswith("refund."):
        data = event.get("data") or {}
        status = {"SUCCEEDED": "succeeded", "FAILED": "failed"}.get(str(data.get("status", "")).upper())
        refund_id = data.get("refund_id") or data.get("id")
        if status and refund_id:
            document = await db.service_requests.find_one({"payment.refund.xendit_refund_id": refund_id})
            if document is not None and document["payment"]["refund"]["status"] == "pending":
                update = {"payment.refund.status": status, "payment.refund.failure_code": str(data.get("failure_code") or "")}
                if status == "succeeded":
                    update["payment.fee_outcome"] = "refunded"
                await db.service_requests.update_one({"id": document["id"]}, {"$set": update})
                refreshed = await find_request_or_404(document["id"])
                if status == "succeeded":
                    await notify(refreshed, "Biaya kunjungan dikembalikan", f"Pengembalian {rupiah(int(data.get('amount') or 0))} untuk {refreshed.request_code} berhasil diproses ke metode pembayaran Anda.")
        return {"ok": True}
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
        balance_due = max(payment.estimate.total - payment.estimate.discount - payment.estimate.promo_discount - payment.visit_fee, 0)
        result = await db.service_requests.update_one(
            {"id": request_id, "payment.estimate.decision": "pending"},
            {"$set": {"payment.estimate.decision": "approved", "payment.estimate.decided_at": now,
                      "payment.fee_outcome": "credited" if payment.visit_fee > 0 else None, "payment.balance_due": balance_due, "updated_at": now}},
        )
        if result.modified_count == 0:
            raise HTTPException(status_code=409, detail="Rincian biaya ini sudah diputuskan")
        refreshed = await find_request_or_404(request_id)
        await notify(refreshed, "Perbaikan disetujui",
                     f"Total {rupiah(payment.estimate.total)}"
                     + (f", diskon pelanggan setia −{rupiah(payment.estimate.discount)}" if payment.estimate.discount else "")
                     + (f", promo {payment.estimate.promo_code} −{rupiah(payment.estimate.promo_discount)}" if payment.estimate.promo_discount else "")
                     + (f", biaya kunjungan −{rupiah(payment.visit_fee)}" if payment.visit_fee else "") + ". "
                     + (f"Sisa tagihan {rupiah(balance_due)} bisa dibayar dari aplikasi." if balance_due else "Tidak ada sisa tagihan."))
        return _customer_view(refreshed)
    reason = payload.reason.strip()
    result = await db.service_requests.update_one(
        {"id": request_id, "payment.estimate.decision": "pending"},
        {"$set": {"payment.estimate.decision": "declined", "payment.estimate.decided_at": now,
                  "payment.estimate.decline_reason": reason, "payment.fee_outcome": "forfeited" if payment.visit_fee > 0 else None}},
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=409, detail="Rincian biaya ini sudah diputuskan")
    refreshed = await find_request_or_404(request_id)
    await apply_status(refreshed, "cancelled",
                       note=f"Pelanggan tidak melanjutkan perbaikan{f': {reason}' if reason else ''}." + (" Biaya kunjungan menjadi pengganti transport." if payment.visit_fee else ""))
    from lib.wa_notify import spawn_staff

    spawn_staff(request_id, "op_estimate_declined", {"alasan": reason or "tidak disebutkan"})
    return _customer_view(await find_request_or_404(request_id))


@router.post("/technician/requests/{request_id}/estimate", response_model=ServiceRequest)
async def send_estimate(request_id: str, payload: EstimateCreate, user: dict = Depends(get_current_user)) -> ServiceRequest:
    from routers.technician import find_scoped_or_404

    current = await find_scoped_or_404(request_id, user)
    payment = current.payment
    if payment is None:
        raise HTTPException(status_code=400, detail="Pesanan gratis tidak memerlukan rincian biaya")
    if payment.visit_fee > 0 and (payment.visit is None or payment.visit.status != "paid"):
        raise HTTPException(status_code=400, detail="Biaya kunjungan belum dibayar")
    if current.status not in ESTIMATE_STATUSES:
        raise HTTPException(status_code=400, detail="Rincian biaya dikirim setelah teknisi ditugaskan dan sebelum servis selesai")
    if payment.estimate is not None and payment.estimate.decision != "pending":
        raise HTTPException(status_code=409, detail="Pelanggan sudah memutuskan rincian biaya ini")
    items = [item.model_copy(update={"name": item.name.strip()}) for item in payload.items]
    total = sum(item.amount for item in items)
    percent = payment.loyalty.percent if payment.loyalty else 0
    loyalty_discount = round(total * percent / 100)
    promo_discount = min(promo_amount(payment.promo, total), total - loyalty_discount)
    estimate = Estimate(items=items, total=total, discount_percent=percent, discount=loyalty_discount,
                        promo_code=payment.promo.code if payment.promo else "", promo_discount=max(promo_discount, 0),
                        note=payload.note.strip(), sent_by_name=user["name"])
    if estimate.total <= 0:
        raise HTTPException(status_code=400, detail="Total biaya harus lebih dari 0")
    await db.service_requests.update_one({"id": request_id}, {"$set": {"payment.estimate": estimate.model_dump(), "updated_at": utcnow()}})
    refreshed = await find_request_or_404(request_id)
    revised = payment.estimate is not None
    from lib.whatsapp import send_status_update, spawn

    spawn(send_status_update(request_id, "estimate"))
    await notify(refreshed, "Rincian biaya diperbarui" if revised else "Rincian biaya dari teknisi",
                 f"Total {rupiah(estimate.total)}"
                 + (f", diskon pelanggan setia {percent}% (−{rupiah(estimate.discount)})" if estimate.discount else "")
                 + (f", promo {estimate.promo_code} (−{rupiah(estimate.promo_discount)})" if estimate.promo_discount else "")
                 + (f", dipotong biaya kunjungan {rupiah(payment.visit_fee)} bila Anda setuju" if payment.visit_fee else "")
                 + ". Buka pesanan untuk menyetujui atau menolak.")
    return refreshed
