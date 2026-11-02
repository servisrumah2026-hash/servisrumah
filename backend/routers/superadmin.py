"""Super admin (business owner): visit-fee setting, finance overview, operator accounts."""

import secrets
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import hash_password, require_superadmin
from lib.db import db
from lib.payments import get_visit_fee, payment_mode
from lib.service_requests import normalise_request
from models.auth import TemporaryPassword
from models.payment import (
    ActiveUpdate,
    FinanceSummary,
    FinanceTransaction,
    OperatorAccount,
    OperatorCreate,
    PaymentSettings,
)

router = APIRouter(prefix="/superadmin", tags=["superadmin"], dependencies=[Depends(require_superadmin)])
JAKARTA = ZoneInfo("Asia/Jakarta")


@router.get("/payment-settings", response_model=PaymentSettings)
async def read_settings() -> PaymentSettings:
    return PaymentSettings(visit_fee=await get_visit_fee())


@router.put("/payment-settings", response_model=PaymentSettings)
async def update_settings(payload: PaymentSettings) -> PaymentSettings:
    await db.settings.update_one({"key": "payment"}, {"$set": {"key": "payment", "visit_fee": payload.visit_fee}}, upsert=True)
    return PaymentSettings(visit_fee=await get_visit_fee())


def _aware(value: datetime | None) -> datetime | None:
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


@router.get("/finance", response_model=FinanceSummary)
async def finance(month: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")) -> FinanceSummary:
    year, mon = map(int, month.split("-"))
    start = datetime(year, mon, 1, tzinfo=JAKARTA).astimezone(timezone.utc)
    end = datetime(year + (mon == 12), mon % 12 + 1, 1, tzinfo=JAKARTA).astimezone(timezone.utc)
    documents = await db.service_requests.find({
        "payment": {"$ne": None},
        "$or": [{"payment.visit.created_at": {"$gte": start, "$lt": end}}, {"payment.balance.created_at": {"$gte": start, "$lt": end}}],
    }).to_list(5000)
    transactions: list[FinanceTransaction] = []
    totals = {"paid": 0, "credited": 0, "forfeited": 0, "held": 0, "balance": 0, "outstanding": 0}
    for document in documents:
        request = normalise_request(document)
        payment = request.payment
        if payment is None:
            continue
        for invoice in (payment.visit, payment.balance):
            if invoice is None or not (start <= _aware(invoice.created_at) < end):
                continue
            transactions.append(FinanceTransaction(
                request_id=request.id, request_code=request.request_code, customer_name=request.customer_name,
                kind=invoice.kind, amount=invoice.amount, status=invoice.status, mode=invoice.mode, method=invoice.method,
                fee_outcome=payment.fee_outcome if invoice.kind == "visit" else None,
                created_at=_aware(invoice.created_at), paid_at=_aware(invoice.paid_at),
            ))
            if invoice.status != "paid":
                continue
            if invoice.kind == "visit":
                totals["paid"] += invoice.amount
                totals[payment.fee_outcome or "held"] += invoice.amount
            else:
                totals["balance"] += invoice.amount
        if payment.balance_due and (payment.balance is None or payment.balance.status != "paid") and request.status != "cancelled":
            totals["outstanding"] += payment.balance_due
    transactions.sort(key=lambda t: t.created_at, reverse=True)
    return FinanceSummary(
        month=month, mode=payment_mode(), visit_fee=await get_visit_fee(),
        visit_fees_paid=totals["paid"], visit_fees_credited=totals["credited"], visit_fees_forfeited=totals["forfeited"],
        visit_fees_held=totals["held"], balances_paid=totals["balance"], total_received=totals["paid"] + totals["balance"],
        outstanding_balance=totals["outstanding"],
        awaiting_payment_orders=await db.service_requests.count_documents({"status": "awaiting_payment"}),
        transactions=transactions,
    )


def _operator(user: dict) -> OperatorAccount:
    return OperatorAccount(id=user["id"], name=user["name"], email=user["email"], role=user["role"],
                           active=user.get("active", True), must_change_password=bool(user.get("must_change_password")))


@router.get("/operators", response_model=list[OperatorAccount])
async def list_operators() -> list[OperatorAccount]:
    users = await db.users.find({"role": {"$in": ["operator", "superadmin"]}}).sort("name", 1).to_list(200)
    return [_operator(user) for user in users]


@router.post("/operators", response_model=OperatorAccount)
async def create_operator(payload: OperatorCreate) -> OperatorAccount:
    email = payload.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email ini sudah dipakai akun lain")
    user = {"id": str(uuid.uuid4()), "email": email, "name": payload.name.strip(), "role": "operator",
            "password_hash": hash_password(payload.password), "must_change_password": True, "active": True}
    await db.users.insert_one(user)
    return _operator(user)


async def _operator_or_404(user_id: str) -> dict:
    user = await db.users.find_one({"id": user_id, "role": "operator"})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun operator tidak ditemukan")
    return user


@router.post("/operators/{user_id}/reset-password", response_model=TemporaryPassword)
async def reset_operator(user_id: str) -> TemporaryPassword:
    user = await _operator_or_404(user_id)
    temporary = f"SR-{secrets.token_urlsafe(6)}"
    await db.users.update_one({"id": user_id}, {"$set": {"password_hash": hash_password(temporary), "must_change_password": True}})
    await db.sessions.delete_many({"user_id": user_id})
    return TemporaryPassword(email=user["email"], temporary_password=temporary)


@router.patch("/operators/{user_id}/active", response_model=OperatorAccount)
async def set_operator_active(user_id: str, payload: ActiveUpdate) -> OperatorAccount:
    await _operator_or_404(user_id)
    await db.users.update_one({"id": user_id}, {"$set": {"active": payload.active}})
    if not payload.active:
        await db.sessions.delete_many({"user_id": user_id})
    return _operator(await _operator_or_404(user_id))
