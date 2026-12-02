"""Super admin (business owner): visit-fee setting, finance overview, operator accounts."""

import io
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from lib.auth import hash_password, require_superadmin
from lib.db import db
from lib.payments import get_settings, get_visit_fee, payment_mode, xendit_refund
from lib.service_requests import find_request_or_404, normalise_request, notify
from lib.staff_alerts import lock_map
from lib.staff_access import RESERVED_PATHS, get_staff_access, login_url, photo_url
from models.service import OwnerReportSettings, OwnerReportView, ReplyTemplateSet
from models.auth import StaffAccess, StaffAccessView, TemporaryPassword
from models.service import RequestBulkDelete, RequestBulkDeleteResult, ServiceRequest
import asyncio

import httpx

from lib.promos import issue_winback, normalise_code, winback_candidates
from lib.whatsapp import send_winback_template, template_language, template_name, whatsapp_configured
from models.payment import (
    OperatorUpdate,
    PromoCode,
    PromoCreate,
    PromoReport,
    PromoReportRow,
    WinbackCandidate,
    WinbackOverview,
    WinbackSend,
    WinbackSendResult,
    ActiveUpdate,
    DailyRevenue,
    RefundCreate,
    RefundInfo,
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
    return await get_settings()


@router.put("/payment-settings", response_model=PaymentSettings)
async def update_settings(payload: PaymentSettings) -> PaymentSettings:
    await db.settings.update_one({"key": "payment"}, {"$set": {"key": "payment", **payload.model_dump()}}, upsert=True)
    return await get_settings()


@router.get("/promos", response_model=list[PromoCode])
async def list_promos() -> list[PromoCode]:
    documents = await db.promo_codes.find().sort("created_at", -1).to_list(200)
    return [PromoCode(**document) for document in documents]


@router.post("/promos", response_model=PromoCode)
async def create_promo(payload: PromoCreate) -> PromoCode:
    if payload.ends_on < payload.starts_on:
        raise HTTPException(status_code=400, detail="Tanggal berakhir harus setelah tanggal mulai")
    if payload.kind == "percent" and payload.value > 90:
        raise HTTPException(status_code=400, detail="Diskon persen maksimal 90%")
    code = normalise_code(payload.code)
    if await db.promo_codes.find_one({"code": code}):
        raise HTTPException(status_code=409, detail="Kode promo ini sudah ada")
    if code.startswith("KANGEN-"):
        raise HTTPException(status_code=400, detail="Awalan KANGEN- dipakai untuk kode pribadi otomatis")
    promo = PromoCode(id=str(uuid.uuid4()), **{**payload.model_dump(), "code": code, "description": payload.description.strip()})
    await db.promo_codes.insert_one(promo.model_dump())
    return promo


@router.patch("/promos/{promo_id}/active", response_model=PromoCode)
async def set_promo_active(promo_id: str, payload: ActiveUpdate) -> PromoCode:
    document = await db.promo_codes.find_one_and_update({"id": promo_id}, {"$set": {"active": payload.active}}, return_document=True)
    if document is None:
        raise HTTPException(status_code=404, detail="Kode promo tidak ditemukan")
    return PromoCode(**document)


@router.get("/promo-report", response_model=PromoReport)
async def promo_report(month: str | None = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")) -> PromoReport:
    """Per code: orders that used it (by order date), outcome, discount given and money actually collected."""
    query: dict = {"payment.promo": {"$ne": None}}
    if month:
        year, mon = map(int, month.split("-"))
        start = datetime(year, mon, 1, tzinfo=JAKARTA).astimezone(timezone.utc)
        end = datetime(year + (mon == 12), mon % 12 + 1, 1, tzinfo=JAKARTA).astimezone(timezone.utc)
        query["created_at"] = {"$gte": start, "$lt": end}
    documents = await db.service_requests.find(query).to_list(10000)
    promos = {p["code"]: p for p in await db.promo_codes.find({}, {"_id": 0, "code": 1, "kind": 1, "value": 1, "origin": 1}).to_list(5000)}
    rows: dict[str, dict] = {}
    for document in documents:
        request = normalise_request(document)
        payment = request.payment
        promo = payment.promo
        meta = promos.get(promo.code, {})
        row = rows.setdefault(promo.code, {"code": promo.code, "kind": promo.kind, "value": promo.value, "origin": meta.get("origin", "manual"),
                                           "orders": 0, "approved": 0, "completed": 0, "cancelled": 0, "discount_given": 0, "revenue": 0, "repair_value": 0})
        row["orders"] += 1
        row["completed"] += request.status == "completed"
        row["cancelled"] += request.status == "cancelled"
        if payment.estimate and payment.estimate.decision == "approved":
            row["approved"] += 1
            row["discount_given"] += payment.estimate.promo_discount
            row["repair_value"] += payment.estimate.total
        for invoice in (payment.visit, payment.balance):
            if invoice and invoice.status == "paid":
                row["revenue"] += invoice.amount
        if payment.refund and payment.refund.status == "succeeded":
            row["revenue"] -= payment.refund.amount
    ordered = sorted(rows.values(), key=lambda row: (-row["revenue"], -row["orders"]))
    # Winback codes are one per customer: roll them up into a single line so the table stays readable.
    winback = [row for row in ordered if row["origin"] == "winback"]
    manual = [PromoReportRow(**row) for row in ordered if row["origin"] != "winback"]
    if winback:
        total = {key: sum(row[key] for row in winback) for key in ("orders", "approved", "completed", "cancelled", "discount_given", "revenue", "repair_value")}
        manual.append(PromoReportRow(code=f"KANGEN-* ({len(winback)} kode)", kind="percent", value=winback[0]["value"], origin="winback", **total))
    return PromoReport(month=month, rows=manual, total_orders=sum(r.orders for r in manual),
                       total_discount=sum(r.discount_given for r in manual), total_revenue=sum(r.revenue for r in manual))


def _candidate_view(candidate: dict) -> WinbackCandidate:
    promo: PromoCode | None = candidate["promo"]
    return WinbackCandidate(
        phone_key=candidate["key"], customer_name=candidate["name"], phone=candidate["phone"], completed=candidate["completed"],
        last_order_at=candidate["last_order"], days_idle=(datetime.now(timezone.utc) - candidate["last_order"]).days,
        code=promo.code if promo else None, code_used=bool(promo and promo.used >= (promo.max_uses or 1)),
        code_ends_on=promo.ends_on if promo else None, wa_sent_at=_aware(promo.wa_sent_at) if promo else None, wa_error=promo.wa_error if promo else "",
    )


@router.get("/winback", response_model=WinbackOverview)
async def winback_overview() -> WinbackOverview:
    settings = await get_settings()
    return WinbackOverview(whatsapp_ready=whatsapp_configured(), template_name=template_name(), template_language=template_language(),
                           winback_days=settings.winback_days, winback_percent=settings.winback_percent,
                           candidates=[_candidate_view(c) for c in await winback_candidates()])


@router.post("/winback/send", response_model=list[WinbackSendResult])
async def winback_send(payload: WinbackSend) -> list[WinbackSendResult]:
    """Super admin button: issue (or reuse) each selected customer's personal code and send it via WhatsApp."""
    if not whatsapp_configured():
        raise HTTPException(status_code=400, detail="WhatsApp belum dihubungkan. Isi token & Phone Number ID WhatsApp Cloud API terlebih dahulu.")
    if not (await get_settings()).winback_enabled:
        raise HTTPException(status_code=400, detail="Hadiah kangen sedang nonaktif")
    candidates = {c["key"]: c for c in await winback_candidates(set(payload.phone_keys))}
    semaphore = asyncio.Semaphore(5)
    async with httpx.AsyncClient(timeout=20) as client:
        async def send(key: str) -> WinbackSendResult:
            candidate = candidates.get(key)
            if candidate is None:
                return WinbackSendResult(phone_key=key, customer_name="", code="", sent=False, message_id=None, error="Bukan kandidat hadiah kangen lagi")
            promo = await issue_winback(candidate)
            if promo.used >= (promo.max_uses or 1):
                return WinbackSendResult(phone_key=key, customer_name=candidate["name"], code=promo.code, sent=False, message_id=None, error="Kode sudah dipakai pelanggan")
            async with semaphore:
                message_id, error = await send_winback_template(client, candidate["phone"], candidate["name"].split(" ")[0], promo.code, promo.value, promo.ends_on)
            update = {"wa_error": error}
            if message_id:
                update.update(wa_sent_at=datetime.now(timezone.utc), wa_message_id=message_id)
            await db.promo_codes.update_one({"id": promo.id}, {"$set": update})
            return WinbackSendResult(phone_key=key, customer_name=candidate["name"], code=promo.code, sent=bool(message_id), message_id=message_id, error=error)
        return list(await asyncio.gather(*(send(key) for key in dict.fromkeys(payload.phone_keys))))


def refundable(request: ServiceRequest) -> bool:
    """Cancelled order whose paid visit fee is still held (workshop cancel, or customer cancel before the visit), not refunded yet."""
    payment = request.payment
    return bool(
        payment and payment.visit and payment.visit.status == "paid" and request.status == "cancelled"
        and payment.fee_outcome == "held" and (payment.refund is None or payment.refund.status == "failed")
    )


@router.post("/requests/{request_id}/refund", response_model=ServiceRequest)
async def record_refund(request_id: str, payload: RefundCreate, user: dict = Depends(require_superadmin)) -> ServiceRequest:
    current = await find_request_or_404(request_id)
    if not refundable(current):
        raise HTTPException(status_code=400, detail="Hanya biaya kunjungan dari pesanan yang dibatalkan bengkel (belum diputuskan pelanggan) yang bisa dikembalikan")
    invoice = current.payment.visit
    reference = payload.reference.strip()
    request_refund = current.payment.refund_request  # customer cancellation: fee minus admin fee, to their bank account
    if request_refund and payload.method == "xendit":
        raise HTTPException(status_code=400, detail="Pembatalan oleh pelanggan dikembalikan lewat transfer ke rekening pelanggan (dipotong biaya administrasi)")
    refund = RefundInfo(amount=request_refund.amount if request_refund else invoice.amount, method=payload.method, status="succeeded", reference=reference,
                        note=payload.note.strip(), by_name=user["name"])
    if payload.method == "xendit":
        attempt = f"refund-{current.id}-v{int(current.payment.refund is not None) + 1}"
        data = await xendit_refund(invoice, attempt)
        status = str(data.get("status", "PENDING")).upper()
        refund = refund.model_copy(update={"status": "succeeded" if status == "SUCCEEDED" else "failed" if status == "FAILED" else "pending",
                                           "xendit_refund_id": data.get("id"), "reference": reference or attempt,
                                           "failure_code": str(data.get("failure_code") or "")})
    elif len(reference) < 3:
        raise HTTPException(status_code=400, detail="Isi nomor referensi transfer pengembalian")
    update = {"payment.refund": refund.model_dump()}
    if refund.status == "succeeded":
        update["payment.fee_outcome"] = "refunded"
    await db.service_requests.update_one({"id": request_id}, {"$set": update})
    refreshed = await find_request_or_404(request_id)
    rupiah = "Rp " + f"{refund.amount:,}".replace(",", ".")
    if refund.status == "succeeded":
        how = "ke metode pembayaran Anda" if refund.method == "xendit" else f"lewat transfer (ref. {refund.reference})"
        await notify(refreshed, "Biaya kunjungan dikembalikan", f"Maaf atas pembatalan {refreshed.request_code}. Biaya kunjungan {rupiah} sudah kami kembalikan {how}.")
    elif refund.status == "pending":
        await notify(refreshed, "Pengembalian diproses", f"Pengembalian biaya kunjungan {rupiah} untuk {refreshed.request_code} sedang diproses Xendit.")
    return refreshed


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
    totals = {"paid": 0, "credited": 0, "forfeited": 0, "held": 0, "refunded": 0, "balance": 0, "outstanding": 0, "refunds_pending": 0}
    first = datetime(year, mon, 1)
    days = {(first.replace(day=1) + timedelta(days=offset)).strftime("%Y-%m-%d"): {"visit": 0, "balance": 0, "refunded": 0}
            for offset in range(((end - start).days) + 1) if (first + timedelta(days=offset)).month == mon}

    def bucket(value: datetime | None) -> dict | None:
        return days.get(_aware(value).astimezone(JAKARTA).strftime("%Y-%m-%d")) if value else None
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
                refundable=invoice.kind == "visit" and refundable(request),
                refund=payment.refund if invoice.kind == "visit" else None,
                refund_request=payment.refund_request if invoice.kind == "visit" else None,
            ))
            if invoice.status != "paid":
                continue
            day = bucket(invoice.paid_at)
            if invoice.kind == "visit":
                totals["paid"] += invoice.amount
                outcome = payment.fee_outcome or "held"
                if outcome == "refunded" and payment.refund and payment.refund.amount < invoice.amount:
                    # Partial refund (customer cancelled before the visit): the admin fee is kept like a forfeited fee.
                    totals["refunded"] += payment.refund.amount
                    totals["forfeited"] += invoice.amount - payment.refund.amount
                else:
                    totals[outcome] += invoice.amount
                if day is not None:
                    day["visit"] += invoice.amount
            else:
                totals["balance"] += invoice.amount
                if day is not None:
                    day["balance"] += invoice.amount
        if payment.refund and payment.refund.status == "succeeded":
            day = bucket(payment.refund.at)
            if day is not None:
                day["refunded"] += payment.refund.amount
        if payment.refund and payment.refund.status == "pending":
            totals["refunds_pending"] += payment.refund.amount
        if payment.balance_due and (payment.balance is None or payment.balance.status != "paid") and request.status != "cancelled":
            totals["outstanding"] += payment.balance_due
    transactions.sort(key=lambda t: t.created_at, reverse=True)
    return FinanceSummary(
        month=month, mode=payment_mode(), visit_fee=await get_visit_fee(),
        visit_fees_paid=totals["paid"], visit_fees_credited=totals["credited"], visit_fees_forfeited=totals["forfeited"],
        visit_fees_held=totals["held"], visit_fees_refunded=totals["refunded"], refunds_pending=totals["refunds_pending"],
        balances_paid=totals["balance"], total_received=totals["paid"] + totals["balance"] - totals["refunded"],
        outstanding_balance=totals["outstanding"],
        awaiting_payment_orders=await db.service_requests.count_documents({"status": "awaiting_payment"}),
        monthly_target=(await get_settings()).monthly_target,
        transactions=transactions,
        daily=[DailyRevenue(date=date, **values) for date, values in sorted(days.items())],
    )


@router.get("/finance.xlsx")
async def finance_export(month: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")) -> Response:
    """Bookkeeping workbook: monthly summary + every transaction (amounts as numbers, WIB times)."""
    data = await finance(month)
    workbook = Workbook()
    head_font, head_fill = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor="0F52BA")
    summary = workbook.active
    summary.title = "Ringkasan"
    summary.append([f"Ringkasan keuangan ServisRumah · {month}", ""])
    summary["A1"].font = Font(bold=True, size=13)
    summary.append(["Mode pembayaran", "Xendit" if data.mode == "xendit" else "SIMULASI (bukan uang sungguhan)"])
    summary.append(["Tarif biaya kunjungan saat ini", data.visit_fee])
    summary.append([])
    summary.append(["Pos", "Jumlah (Rp)"])
    for cell in summary[5]:
        cell.font, cell.fill = head_font, head_fill
    for label, value in [
        ("Total diterima", data.total_received),
        ("Biaya kunjungan dibayar", data.visit_fees_paid),
        ("  · dipotong ke tagihan (dilanjutkan)", data.visit_fees_credited),
        ("  · hangus sebagai pengganti transport", data.visit_fees_forfeited),
        ("  · menunggu keputusan pelanggan", data.visit_fees_held),
        ("  · dikembalikan (dibatalkan bengkel)", data.visit_fees_refunded),
        ("Pelunasan dibayar", data.balances_paid),
        ("Sisa tagihan belum dibayar", data.outstanding_balance),
    ]:
        summary.append([label, value])
    summary.append(["Pesanan menunggu pembayaran (saat ini)", data.awaiting_payment_orders])
    for row in summary.iter_rows(min_row=3, max_col=2):
        if isinstance(row[1].value, int):
            row[1].number_format = "#,##0"
    summary.column_dimensions["A"].width = 44
    summary.column_dimensions["B"].width = 34

    sheet = workbook.create_sheet("Transaksi")
    headers = ["Kode pesanan", "Pelanggan", "Jenis", "Jumlah (Rp)", "Status", "Keterangan biaya kunjungan", "Metode", "Mode", "Dibuat (WIB)", "Dibayar (WIB)", "Pengembalian"]
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font, cell.fill = head_font, head_fill
    outcome = {"held": "Menunggu keputusan", "credited": "Dipotong ke tagihan", "forfeited": "Hangus (transport)", "refunded": "Dikembalikan"}
    status = {"paid": "Lunas", "pending": "Menunggu", "expired": "Kedaluwarsa"}
    local = lambda value: value.astimezone(JAKARTA).strftime("%Y-%m-%d %H:%M") if value else ""
    for t in data.transactions:
        sheet.append([t.request_code, t.customer_name, "Biaya kunjungan" if t.kind == "visit" else "Pelunasan", t.amount, status[t.status],
                      outcome.get(t.fee_outcome or "", "") if t.status == "paid" else "", t.method, "Xendit" if t.mode == "xendit" else "Simulasi",
                      local(t.created_at), local(t.paid_at),
                      f"{t.refund.method} · {t.refund.status} · {t.refund.reference}" if t.refund else ""])
        sheet.cell(row=sheet.max_row, column=4).number_format = "#,##0"
    for index, width in enumerate([14, 24, 16, 14, 12, 24, 22, 10, 17, 17], start=1):
        sheet.column_dimensions[chr(64 + index)].width = width
    sheet.freeze_panes = "A2"
    daily = workbook.create_sheet("Harian")
    daily.append(["Tanggal", "Biaya kunjungan (Rp)", "Pelunasan (Rp)", "Dikembalikan (Rp)", "Bersih (Rp)"])
    for cell in daily[1]:
        cell.font, cell.fill = head_font, head_fill
    for day in data.daily:
        daily.append([day.date, day.visit, day.balance, day.refunded, day.visit + day.balance - day.refunded])
    for column in "ABCDE":
        daily.column_dimensions[column].width = 20
    buffer = io.BytesIO()
    workbook.save(buffer)
    return Response(content=buffer.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="keuangan-servisrumah-{month}.xlsx"'})


def _operator(user: dict) -> OperatorAccount:
    return OperatorAccount(id=user["id"], name=user["name"], email=user["email"], role=user["role"],
                           active=user.get("active", True), must_change_password=bool(user.get("must_change_password")), photo_url=photo_url(user))


@router.post("/operators/{user_id}/unlock", response_model=OperatorAccount)
async def unlock_operator(user_id: str) -> OperatorAccount:
    """Lift an operator's (or another super admin's) 10-minute login block early."""
    user = await db.users.find_one({"id": user_id, "role": {"$in": ["operator", "superadmin", "assessor"]}})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun operator tidak ditemukan")
    await db.login_attempts.delete_one({"email": user["email"]})
    return _operator(user)


@router.get("/owner-report", response_model=OwnerReportView)
async def owner_report() -> OwnerReportView:
    from lib.daily_jobs import get_owner_report

    return await get_owner_report()


@router.put("/owner-report", response_model=OwnerReportView)
async def update_owner_report(payload: OwnerReportSettings) -> OwnerReportView:
    from lib.daily_jobs import get_owner_report

    await db.settings.update_one({"key": "owner_report"}, {"$set": {"email": payload.email.strip().lower(), "enabled": payload.enabled}}, upsert=True)
    return await get_owner_report()


@router.post("/owner-report/send", response_model=OwnerReportView)
async def send_owner_report_now() -> OwnerReportView:
    """Send yesterday's summary right away (test / missed morning)."""
    from lib.daily_jobs import send_owner_summary

    return await send_owner_summary(force=True)


@router.put("/reply-templates", response_model=ReplyTemplateSet)
async def update_reply_templates(payload: ReplyTemplateSet) -> ReplyTemplateSet:
    await db.settings.update_one({"key": "reply_templates"}, {"$set": {"templates": [t.model_dump() for t in payload.templates]}}, upsert=True)
    return payload


@router.delete("/reply-templates", response_model=ReplyTemplateSet)
async def reset_reply_templates() -> ReplyTemplateSet:
    from lib.reply_templates import DEFAULT_TEMPLATES

    await db.settings.delete_one({"key": "reply_templates"})
    return ReplyTemplateSet(templates=DEFAULT_TEMPLATES)


@router.post("/staff-access/reopen-secret", response_model=StaffAccessView)
async def reopen_secret_path() -> StaffAccessView:
    """Emergency: subdomain broke → let the secret path work again until the subdomain is visited anew."""
    await db.settings.update_one({"key": "staff_access"}, {"$set": {"staff_host_live_at": None}})
    return await staff_access()


@router.get("/staff-access", response_model=StaffAccessView)
async def staff_access() -> StaffAccessView:
    from lib.staff_access import staff_host_live_at

    return StaffAccessView(**(await get_staff_access()).model_dump(), login_url=await login_url(), staff_host_live_at=await staff_host_live_at())


@router.put("/staff-access", response_model=StaffAccessView)
async def update_staff_access(payload: StaffAccess) -> StaffAccessView:
    path = payload.login_path.strip().lower() if payload.login_path else None
    if path in RESERVED_PATHS:
        raise HTTPException(status_code=400, detail="Alamat itu dipakai halaman lain, pilih yang lain")
    host = payload.staff_host.strip().lower() if payload.staff_host else None
    current = await get_staff_access()
    fields = {"login_path": path, "default_password": payload.default_password, "staff_host": host}
    if host != current.staff_host:
        fields["staff_host_live_at"] = None  # new subdomain must prove itself again before the secret path closes
    await db.settings.update_one({"key": "staff_access"}, {"$set": fields}, upsert=True)
    return await staff_access()


@router.get("/operators", response_model=list[OperatorAccount])
async def list_operators() -> list[OperatorAccount]:
    users = await db.users.find({"role": {"$in": ["operator", "superadmin", "assessor"]}}).sort("name", 1).to_list(200)
    locks = await lock_map([user["email"] for user in users])
    return [_operator(user).model_copy(update={"locked_until": locks.get(user["email"])}) for user in users]


@router.post("/operators", response_model=OperatorAccount)
async def create_operator(payload: OperatorCreate) -> OperatorAccount:
    email = payload.email.strip().lower()
    if payload.password and len(payload.password) < 8:
        raise HTTPException(status_code=422, detail="Kata sandi awal minimal 8 karakter")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email ini sudah dipakai akun lain")
    user = {"id": str(uuid.uuid4()), "email": email, "name": payload.name.strip(), "role": payload.role,
            "password_hash": hash_password(payload.password or (await get_staff_access()).default_password), "must_change_password": True, "active": True}
    await db.users.insert_one(user)
    return _operator(user)


async def _operator_or_404(user_id: str) -> dict:
    user = await db.users.find_one({"id": user_id, "role": {"$in": ["operator", "assessor"]}})
    if user is None:
        raise HTTPException(status_code=404, detail="Akun operator/asesor tidak ditemukan")
    return user


@router.put("/operators/{user_id}", response_model=OperatorAccount)
async def update_operator(user_id: str, payload: OperatorUpdate) -> OperatorAccount:
    user = await _operator_or_404(user_id)
    email = payload.email.strip().lower()
    if email != user["email"] and await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email ini sudah dipakai akun lain")
    await db.users.update_one({"id": user_id}, {"$set": {"name": payload.name.strip(), "email": email, "role": payload.role}})
    if payload.role != user["role"] or email != user["email"]:
        await db.sessions.delete_many({"user_id": user_id})  # new role / login takes effect on next sign-in
        await db.login_attempts.delete_one({"email": user["email"]})
    return _operator(await _operator_or_404(user_id))


@router.delete("/operators/{user_id}", response_model=OperatorAccount)
async def delete_operator(user_id: str) -> OperatorAccount:
    """Super admin accounts can never be deleted here (_operator_or_404 only matches operator / assessor)."""
    user = await _operator_or_404(user_id)
    gone = _operator(user)
    for collection in (db.sessions, db.push_subscriptions):
        await collection.delete_many({"user_id": user_id})
    await db.login_attempts.delete_one({"email": user["email"]})
    await db.users.delete_one({"id": user_id})
    return gone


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


@router.post("/service-requests/bulk-delete", response_model=RequestBulkDeleteResult)
async def bulk_delete_requests(payload: RequestBulkDelete) -> RequestBulkDeleteResult:
    ids = list(dict.fromkeys(payload.ids))
    documents = await db.service_requests.find({"id": {"$in": ids}}, {"photo_ids": 1, "before_photo_ids": 1, "after_photo_ids": 1, "signature_photo_id": 1}).to_list(len(ids))
    photo_ids: set[str] = set()
    for document in documents:
        for key in ("photo_ids", "before_photo_ids", "after_photo_ids"):
            photo_ids.update(document.get(key) or [])
        if document.get("signature_photo_id"):
            photo_ids.add(document["signature_photo_id"])
    found = [document["_id"] for document in documents]
    result = await db.service_requests.delete_many({"_id": {"$in": found}})
    await db.notifications.delete_many({"request_id": {"$in": ids}})
    photos = await db.photos.delete_many({"id": {"$in": list(photo_ids)}}) if photo_ids else None
    return RequestBulkDeleteResult(deleted=result.deleted_count, photos_deleted=photos.deleted_count if photos else 0)
