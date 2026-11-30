"""Daily 07.00 WIB job: tomorrow's visit reminders, payment reminders to customers (max 3: day 1, 3, 7 after completion) and the owner's summary of yesterday."""

import logging
from datetime import datetime, time, timedelta, timezone
from html import escape
from zoneinfo import ZoneInfo

from lib.db import db
from lib.service_requests import normalise_request
from models.service import OwnerReportView, utcnow

logger = logging.getLogger(__name__)
JAKARTA = ZoneInfo("Asia/Jakarta")
REMINDER_DAYS = [1, 3, 7]  # days after completion for reminder #1, #2, #3
DEFAULT_OWNER_EMAIL = "parno86@gmail.com"


def _aware(value: datetime | None) -> datetime | None:
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


async def get_owner_report() -> OwnerReportView:
    document = await db.settings.find_one({"key": "owner_report"}) or {}
    return OwnerReportView(email=document.get("email") or DEFAULT_OWNER_EMAIL, enabled=document.get("enabled", True),
                           last_sent_at=_aware(document.get("last_sent_at")), last_status=document.get("last_status", ""),
                           last_detail=document.get("last_detail", ""))


async def send_balance_reminders(now: datetime | None = None) -> int:
    from lib.email import send_customer_document

    now = now or utcnow()
    documents = await db.service_requests.find({
        "status": "completed", "email": {"$nin": ["", None]}, "payment.balance_due": {"$gt": 0}, "payment.balance.status": {"$ne": "paid"},
    }).to_list(1000)
    sent = 0
    for document in documents:
        request = normalise_request(document)
        done = [e.at for e in request.status_history if e.status == "completed"]
        if not done:
            continue
        wa_already = sum(1 for e in request.wa_log if e.kind == "balance_reminder" and e.status == "sent")
        if wa_already < len(REMINDER_DAYS) and now - _aware(done[-1]) >= timedelta(days=REMINDER_DAYS[wa_already]) - timedelta(hours=2):
            from lib import wa_notify

            if await wa_notify.gateway_ready():
                await wa_notify.notify_customer(request.id, "balance_reminder")
        already = sum(1 for e in request.email_log if e.kind == "balance_reminder" and e.status == "sent")
        if already >= len(REMINDER_DAYS):
            continue
        if now - _aware(done[-1]) < timedelta(days=REMINDER_DAYS[already]) - timedelta(hours=2):  # small slack so 07.00 runs aren't missed
            continue
        entry = await send_customer_document(request.id, "balance_reminder")
        sent += entry.status == "sent"
    return sent


async def send_visit_reminders(now: datetime | None = None) -> int:
    """Email customers whose visit is tomorrow (WIB) — once per order per visit date."""
    from lib.email import send_customer_document

    now = now or utcnow()
    tomorrow = (now.astimezone(JAKARTA).date() + timedelta(days=1)).isoformat()
    from lib.whatsapp import send_status_update

    documents = await db.service_requests.find({"preferred_date": tomorrow, "status": {"$in": ["pending", "accepted", "assigned"]},
                                                "presence_confirmed_at": None}).to_list(1000)
    sent = 0
    for document in documents:
        request = normalise_request(document)
        if request.email and not any(e.kind == "visit_reminder" and e.status == "sent" and now - _aware(e.at) < timedelta(hours=36) for e in request.email_log):
            entry = await send_customer_document(request.id, "visit_reminder")
            sent += entry.status == "sent"
        # WhatsApp (opted-in customers): reply HADIR to confirm. Outcome lands in wa_log (skipped when WhatsApp isn't connected).
        if request.whatsapp_opt_in and not any(e.kind == "visit_reminder" and e.status == "sent" and now - _aware(e.at) < timedelta(hours=36) for e in request.wa_log):
            await send_status_update(request.id, "visit_reminder")
    return sent


def _rupiah(amount: int) -> str:
    return "Rp " + f"{amount:,}".replace(",", ".")


async def build_owner_summary(day: str) -> tuple[str, str]:
    """Subject + HTML for one WIB calendar day (YYYY-MM-DD)."""
    from lib.email import _app_url, _brand, _layout

    start = datetime.combine(datetime.fromisoformat(day).date(), time(0), JAKARTA).astimezone(timezone.utc)
    end = start + timedelta(days=1)
    created = await db.service_requests.count_documents({"created_at": {"$gte": start, "$lt": end}, "status": {"$ne": "awaiting_payment"}})
    completed = await db.service_requests.count_documents({"status_history": {"$elemMatch": {"status": "completed", "at": {"$gte": start, "$lt": end}}}})
    cancelled = await db.service_requests.count_documents({"status_history": {"$elemMatch": {"status": "cancelled", "at": {"$gte": start, "$lt": end}}}})
    revenue = {"visit": 0, "balance": 0}
    async for document in db.service_requests.find({"$or": [{"payment.visit.paid_at": {"$gte": start, "$lt": end}}, {"payment.balance.paid_at": {"$gte": start, "$lt": end}}]}):
        for kind in ("visit", "balance"):
            invoice = (document.get("payment") or {}).get(kind) or {}
            paid_at = _aware(invoice.get("paid_at"))
            if invoice.get("status") == "paid" and paid_at and start <= paid_at < end:
                revenue[kind] += invoice.get("amount", 0)
    reviews = await db.service_requests.find({"rating.created_at": {"$gte": start, "$lt": end}}, {"rating": 1, "customer_name": 1, "request_code": 1}).to_list(200)
    stars = [r["rating"]["stars"] for r in reviews]
    unreplied = await db.service_requests.count_documents({"rating": {"$ne": None}, "rating.reply": {"$in": [None, ""]}})
    outstanding = 0
    async for document in db.service_requests.find({"status": "completed", "payment.balance_due": {"$gt": 0}, "payment.balance.status": {"$ne": "paid"}}, {"payment.balance_due": 1}):
        outstanding += document["payment"]["balance_due"]
    brand = await _brand()
    d = datetime.fromisoformat(day)
    label = f"{d.day} {['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][d.month - 1]} {d.year}"
    cell = 'style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-size:14px;color:#334155"'
    num = 'style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-size:14px;font-weight:bold;color:#0F172A;text-align:right"'
    rows = [("Pendapatan masuk", _rupiah(revenue["visit"] + revenue["balance"])), ("· Biaya kunjungan", _rupiah(revenue["visit"])), ("· Pelunasan", _rupiah(revenue["balance"])),
            ("Pesanan baru", str(created)), ("Servis selesai", str(completed)), ("Dibatalkan", str(cancelled)),
            ("Ulasan baru", f"{len(stars)}" + (f" · rata-rata {sum(stars) / len(stars):.1f}★" if stars else "")),
            ("Ulasan belum dibalas (total)", str(unreplied)), ("Sisa tagihan belum lunas (total)", _rupiah(outstanding))]
    table = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + "".join(
        f"<tr><td {cell}>{escape(k)}</td><td {num}>{escape(v)}</td></tr>" for k, v in rows) + "</table>"
    review_lines = "".join(f'<p style="margin:6px 0;font-size:13px;color:#475569">{"★" * r["rating"]["stars"]} {escape(r["request_code"])} — “{escape((r["rating"].get("review") or "tanpa ulasan tertulis")[:140])}”</p>' for r in reviews[:5])
    lines = [f"Berikut ringkasan operasional <strong>{label}</strong>.", table + (f'<p style="margin:16px 0 4px;font-size:13px;font-weight:bold;color:#0F172A">Ulasan kemarin</p>{review_lines}' if review_lines else "")]
    html = _layout(brand, "Selamat pagi,", lines, "Buka panel", f"{_app_url()}/teknisi",
                   footer=f"Ringkasan harian otomatis untuk pemilik {escape(brand)}; atur penerimanya di tab Keuangan panel super admin. ")
    return f"Ringkasan {label} — {brand}", html


async def send_owner_summary(day: str | None = None, force: bool = False) -> OwnerReportView:
    from lib.email import _send

    settings = await get_owner_report()
    if not settings.enabled and not force:
        return settings
    day = day or (datetime.now(JAKARTA).date() - timedelta(days=1)).isoformat()
    try:
        subject, html = await build_owner_summary(day)
        await _send(settings.email, subject, html)
        status, detail = "sent", f"Ringkasan {day}"
    except Exception as exc:
        logger.exception("owner summary failed: %s", exc)
        status, detail = "failed", str(exc)[:200]
    await db.settings.update_one({"key": "owner_report"}, {"$set": {"last_sent_at": utcnow(), "last_status": status, "last_detail": detail}}, upsert=True)
    return await get_owner_report()


async def send_interview_reminders(now: datetime | None = None) -> int:
    """07.00 WIB: remind applicants whose interview / practical test is tomorrow (email + WhatsApp), once per scheduled date."""
    from lib.email import human_day, send_application_interview
    from lib.whatsapp import send_interview_reminder
    from models.application import INTERVIEW_LABELS

    local = (now or datetime.now(JAKARTA)).astimezone(JAKARTA)
    tomorrow = (local.date() + timedelta(days=1)).isoformat()
    sent = 0
    query = {"status": "pending", "interview.date": tomorrow, "interview_reminded_for": {"$ne": tomorrow}}
    for doc in await db.technician_applications.find(query, {"_id": 0}).to_list(200):
        claimed = await db.technician_applications.update_one({"id": doc["id"], "interview_reminded_for": {"$ne": tomorrow}}, {"$set": {"interview_reminded_for": tomorrow}})
        if claimed.modified_count == 0:
            continue
        iv = doc["interview"]
        label = INTERVIEW_LABELS[iv["kind"]]
        try:
            await send_application_interview(doc["email"], doc["name"], doc["code"], label, iv["date"], iv["time"], iv["location"], iv.get("note", ""), reminder=True,
                                             attend_token=doc.get("attend_token"))
            mail = "sent"
        except (RuntimeError, ValueError) as exc:
            mail = f"failed: {exc}"
        wa = await send_interview_reminder(doc["phone"], doc["name"], label, f"{human_day(iv['date'])} pukul {iv['time']} WIB", iv["location"])
        await db.technician_applications.update_one({"id": doc["id"]}, {"$set": {"interview_reminder_status": {"email": mail, "whatsapp": wa, "at": utcnow()}}})
        sent += 1
    return sent


async def run_daily(run_id: str) -> None:
    try:
        reminders = await send_balance_reminders()
        visits = await send_visit_reminders()
        await send_interview_reminders()
        report = await send_owner_summary()
        await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"finished_at": utcnow(), "reminders": reminders, "visit_reminders": visits, "report": report.last_status}})
    except Exception as exc:
        logger.exception("daily job failed: %s", exc)
