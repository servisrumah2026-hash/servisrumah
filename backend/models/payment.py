"""Payment models: visit fee (paid at booking), technician cost estimate, and the remaining balance.

Rule: the first-visit fee is charged when the order is made. If the customer approves the estimate,
that fee is credited against the total bill; if they decline, it is forfeited as the transport fee.
"""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

PaymentKind = Literal["visit", "balance"]
InvoiceStatus = Literal["pending", "paid", "expired"]
PaymentMode = Literal["xendit", "simulasi"]
FeeOutcome = Literal["held", "credited", "forfeited"]
EstimateDecisionValue = Literal["pending", "approved", "declined"]
DEFAULT_VISIT_FEE = 50000


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PaymentInvoice(BaseModel):
    kind: PaymentKind
    external_id: str
    invoice_id: str | None = None
    invoice_url: str
    amount: int
    status: InvoiceStatus = "pending"
    mode: PaymentMode
    method: str = ""
    created_at: datetime = Field(default_factory=_utcnow)
    expires_at: datetime | None = None
    paid_at: datetime | None = None


class EstimateItem(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    amount: int = Field(ge=0, le=100_000_000)


class Estimate(BaseModel):
    items: list[EstimateItem]
    total: int
    note: str = ""
    sent_by_name: str
    sent_at: datetime = Field(default_factory=_utcnow)
    decision: EstimateDecisionValue = "pending"
    decided_at: datetime | None = None
    decline_reason: str = ""


class EstimateCreate(BaseModel):
    items: list[EstimateItem] = Field(min_length=1, max_length=20)
    note: str = Field(default="", max_length=500)


class EstimateDecision(BaseModel):
    approve: bool
    reason: str = Field(default="", max_length=300)


class PaymentInfo(BaseModel):
    visit_fee: int
    visit: PaymentInvoice | None = None
    estimate: Estimate | None = None
    balance_due: int | None = None  # estimate total minus the credited visit fee (set on approval)
    balance: PaymentInvoice | None = None
    fee_outcome: FeeOutcome | None = None  # None until the visit fee is paid
    attempts: int = 0


class PaymentConfig(BaseModel):
    visit_fee: int
    mode: PaymentMode


class PaymentSettings(BaseModel):
    visit_fee: int = Field(ge=0, le=10_000_000)


class PaymentCheckout(BaseModel):
    invoice_url: str
    amount: int
    status: InvoiceStatus
    mode: PaymentMode


class FinanceTransaction(BaseModel):
    request_id: str
    request_code: str
    customer_name: str
    kind: PaymentKind
    amount: int
    status: InvoiceStatus
    mode: PaymentMode
    method: str
    fee_outcome: FeeOutcome | None
    created_at: datetime
    paid_at: datetime | None


class FinanceSummary(BaseModel):
    month: str
    mode: PaymentMode
    visit_fee: int
    visit_fees_paid: int
    visit_fees_credited: int
    visit_fees_forfeited: int
    visit_fees_held: int
    balances_paid: int
    total_received: int
    outstanding_balance: int
    awaiting_payment_orders: int
    transactions: list[FinanceTransaction]


class OperatorAccount(BaseModel):
    id: str
    name: str
    email: str
    role: Literal["operator", "superadmin"]
    active: bool
    must_change_password: bool


class OperatorCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)


class ActiveUpdate(BaseModel):
    active: bool


class SimulatedPayment(BaseModel):
    method: str = Field(default="QRIS", max_length=40)
