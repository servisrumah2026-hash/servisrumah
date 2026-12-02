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
FeeOutcome = Literal["held", "credited", "forfeited", "refunded"]
RefundMethod = Literal["manual", "xendit"]
RefundStatus = Literal["pending", "succeeded", "failed"]
DEFAULT_LOYALTY_THRESHOLD = 3
DEFAULT_LOYALTY_PERCENT = 10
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
    discount_percent: int = 0  # loyal-customer discount applied to the repair total
    discount: int = 0
    promo_code: str = ""
    promo_discount: int = 0  # stacks with the loyalty discount; both capped at the total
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


class LoyaltyInfo(BaseModel):
    """Snapshot at booking time: the customer had `completed_before` finished paid visits on this phone number."""
    completed_before: int
    percent: int
    free_visit: bool


PromoKind = Literal["percent", "amount"]


class AppliedPromo(BaseModel):
    code: str
    kind: PromoKind
    value: int


class PromoCode(BaseModel):
    id: str
    code: str
    kind: PromoKind
    value: int
    description: str = ""
    starts_on: str  # YYYY-MM-DD (WIB), inclusive
    ends_on: str
    max_uses: int | None = None
    used: int = 0
    active: bool = True
    created_at: datetime = Field(default_factory=_utcnow)
    phone_key: str | None = None  # personal (win-back) code: only this phone number may use it
    wa_sent_at: datetime | None = None
    wa_message_id: str | None = None
    wa_error: str = ""
    origin: Literal["manual", "winback"] = "manual"
    customer_name: str = ""


class PublicPromo(BaseModel):
    """What the home-page banner shows: seasonal, public, currently redeemable codes."""
    code: str
    kind: PromoKind
    value: int
    description: str
    ends_on: str
    remaining: int | None


class PromoCreate(BaseModel):
    code: str = Field(min_length=3, max_length=20, pattern=r"^[A-Za-z0-9-]+$")
    kind: PromoKind
    value: int = Field(ge=1, le=10_000_000)
    description: str = Field(default="", max_length=120)
    starts_on: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    ends_on: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    max_uses: int | None = Field(default=None, ge=1, le=100_000)


class WinbackCandidate(BaseModel):
    phone_key: str
    customer_name: str
    phone: str
    completed: int
    last_order_at: datetime
    days_idle: int
    code: str | None
    code_used: bool
    code_ends_on: str | None
    wa_sent_at: datetime | None
    wa_error: str


class WinbackOverview(BaseModel):
    whatsapp_ready: bool
    template_name: str
    template_language: str
    winback_days: int
    winback_percent: int
    candidates: list[WinbackCandidate]


class WinbackSend(BaseModel):
    phone_keys: list[str] = Field(min_length=1, max_length=100)


class WinbackSendResult(BaseModel):
    phone_key: str
    customer_name: str
    code: str
    sent: bool
    message_id: str | None
    error: str


class PromoReportRow(BaseModel):
    code: str
    kind: PromoKind
    value: int
    origin: Literal["manual", "winback"]
    orders: int
    approved: int
    completed: int
    cancelled: int
    discount_given: int
    revenue: int  # visit fees + balances actually paid on orders that used the code (net of refunds)
    repair_value: int  # approved estimate totals


class PromoReport(BaseModel):
    month: str | None
    rows: list[PromoReportRow]
    total_orders: int
    total_discount: int
    total_revenue: int


class PromoCheck(BaseModel):
    valid: bool
    message: str
    promo: AppliedPromo | None = None


class RefundInfo(BaseModel):
    amount: int
    method: RefundMethod
    status: RefundStatus
    reference: str = ""
    note: str = ""
    by_name: str
    at: datetime = Field(default_factory=_utcnow)
    xendit_refund_id: str | None = None
    failure_code: str = ""


CANCEL_ADMIN_FEE_PERCENT = 10  # customer cancels before any visit: visit fee refunded minus this admin fee


class RefundRequest(BaseModel):
    """Bank account the customer gave when cancelling before the technician visited (refund = fee − admin fee)."""
    bank_name: str
    account_number: str
    account_name: str
    amount: int
    admin_fee: int
    requested_at: datetime = Field(default_factory=_utcnow)


class RefundCreate(BaseModel):
    method: RefundMethod
    reference: str = Field(default="", max_length=100)
    note: str = Field(default="", max_length=300)


class PaymentInfo(BaseModel):
    visit_fee: int
    visit: PaymentInvoice | None = None
    estimate: Estimate | None = None
    balance_due: int | None = None  # estimate total minus the credited visit fee (set on approval)
    balance: PaymentInvoice | None = None
    fee_outcome: FeeOutcome | None = None  # None until the visit fee is paid
    attempts: int = 0
    loyalty: LoyaltyInfo | None = None
    promo: AppliedPromo | None = None
    refund: RefundInfo | None = None
    refund_request: RefundRequest | None = None


class PaymentConfig(BaseModel):
    visit_fee: int
    mode: PaymentMode


class PaymentSettings(BaseModel):
    visit_fee: int = Field(ge=0, le=10_000_000)
    loyalty_threshold: int = Field(default=DEFAULT_LOYALTY_THRESHOLD, ge=1, le=50)
    loyalty_percent: int = Field(default=DEFAULT_LOYALTY_PERCENT, ge=0, le=50)
    loyalty_free_visit: bool = True
    monthly_target: int = Field(default=0, ge=0, le=10_000_000_000)  # 0 = no target
    winback_enabled: bool = True
    winback_days: int = Field(default=60, ge=14, le=365)  # loyal customer idle this long gets a personal code
    winback_percent: int = Field(default=15, ge=1, le=90)
    winback_valid_days: int = Field(default=30, ge=1, le=180)
    auto_assign_enabled: bool = True  # assign the top suggestion as soon as an order enters the queue
    auto_assign_min_score: int = Field(default=60, ge=0, le=100)


class LoyaltyStatus(BaseModel):
    eligible: bool
    completed: int
    threshold: int
    percent: int
    free_visit: bool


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
    refundable: bool = False
    refund: RefundInfo | None = None
    refund_request: RefundRequest | None = None


class DailyRevenue(BaseModel):
    date: str  # YYYY-MM-DD (WIB)
    visit: int
    balance: int
    refunded: int


class FinanceSummary(BaseModel):
    month: str
    mode: PaymentMode
    visit_fee: int
    visit_fees_paid: int
    visit_fees_credited: int
    visit_fees_forfeited: int
    visit_fees_held: int
    visit_fees_refunded: int
    refunds_pending: int
    balances_paid: int
    total_received: int
    outstanding_balance: int
    awaiting_payment_orders: int
    monthly_target: int
    transactions: list[FinanceTransaction]
    daily: list[DailyRevenue]


class OperatorUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    role: Literal["operator", "assessor"]


class OperatorAccount(BaseModel):
    id: str
    name: str
    email: str
    role: Literal["operator", "superadmin", "assessor"]
    active: bool
    must_change_password: bool
    photo_url: str | None = None
    locked_until: datetime | None = None


class OperatorCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(default="", max_length=200)  # empty → standard initial password
    role: Literal["operator", "assessor"] = "operator"  # assessor = only reviews technician applications


class ActiveUpdate(BaseModel):
    active: bool


class SimulatedPayment(BaseModel):
    method: str = Field(default="QRIS", max_length=40)
