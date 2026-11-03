"""Operator tools: business profile (shown on proof PDFs), slot-load check, monthly spreadsheet export."""

import io
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from lib.auth import require_operator
from lib.business import get_business
from lib.db import db
from lib.service_requests import normalise_request
from lib.service_requests import apply_status, find_request_or_404
from lib.leaves import leave_on
from lib.performance import performance_report
from lib.suggest import suggest_technicians
from models.business import BulkAssign, BulkAssignResult, BulkSlotIssue, BusinessProfile, SlotLoad
from models.service import PerformanceReport, TechnicianSuggestion, UnconfirmedVisit, UnconfirmedVisits, CLOSED_STATUSES, DEFAULT_MAX_PER_SLOT, STATUS_LABELS, TIME_SLOT_LABELS

router = APIRouter(prefix="/operator", tags=["operator"], dependencies=[Depends(require_operator)])
JAKARTA = ZoneInfo("Asia/Jakarta")
HEADER_FILL = PatternFill("solid", fgColor="0F52BA")


@router.get("/business", response_model=BusinessProfile)
async def read_business() -> BusinessProfile:
    return await get_business()


@router.put("/business", response_model=BusinessProfile)
async def update_business(payload: BusinessProfile) -> BusinessProfile:
    if payload.logo_photo_id and await db.photos.count_documents({"id": payload.logo_photo_id}) == 0:
        raise HTTPException(status_code=400, detail="Logo tidak ditemukan, silakan unggah ulang")
    clean = {**payload.model_dump(), "name": payload.name.strip(), "address": payload.address.strip(), "phone": payload.phone.strip()}
    await db.settings.update_one({"key": "business"}, {"$set": {"key": "business", **clean}}, upsert=True)
    return await get_business()


@router.get("/slot-load", response_model=SlotLoad)
async def slot_load(
    technician_id: str,
    date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"),
    time_slot: str = Query(pattern="^(pagi|siang|sore)$"),
    exclude_id: str | None = None,
) -> SlotLoad:
    """How many open visits the technician already has in that slot vs. their limit (for the assign warning)."""
    technician = await db.technicians.find_one({"id": technician_id})
    if technician is None:
        raise HTTPException(status_code=404, detail="Teknisi tidak ditemukan")
    query: dict = {"technician_id": technician_id, "preferred_date": date, "time_slot": time_slot, "status": {"$nin": sorted(CLOSED_STATUSES)}}
    if exclude_id:
        query["id"] = {"$ne": exclude_id}
    taken = await db.service_requests.count_documents(query)
    limit = technician.get("max_per_slot", DEFAULT_MAX_PER_SLOT)
    return SlotLoad(taken=taken, limit=limit, full=taken >= limit)


BULK_ASSIGNABLE = {"pending", "accepted", "assigned"}


@router.get("/unconfirmed-visits", response_model=UnconfirmedVisits)
async def unconfirmed_visits(date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")) -> UnconfirmedVisits:
    """Visits on `date` (default tomorrow, WIB) whose customer hasn't confirmed being home — for operator follow-up calls."""
    from datetime import date as date_cls, timedelta

    from lib.dates import today_iso

    day = date or (date_cls.fromisoformat(today_iso("Asia/Jakarta")) + timedelta(days=1)).isoformat()
    documents = await db.service_requests.find({"preferred_date": day, "status": {"$in": ["pending", "accepted", "assigned"]}}).sort("time_slot", 1).to_list(500)
    order = {"pagi": 0, "siang": 1, "sore": 2}
    pending = sorted((d for d in documents if not d.get("presence_confirmed_at")), key=lambda d: (order.get(d.get("time_slot"), 9), d.get("technician_name") or ""))
    visits = [UnconfirmedVisit(id=d["id"], request_code=d["request_code"], customer_name=d["customer_name"], phone=d["phone"], technician_id=d.get("technician_id"),
                               technician_name=d.get("technician_name"), time_slot=d["time_slot"], status=d["status"],
                               email_reminded=any(e.get("kind") == "visit_reminder" and e.get("status") == "sent" for e in d.get("email_log", [])),
                               whatsapp_reminded=any(e.get("kind") == "visit_reminder" and e.get("status") == "sent" for e in d.get("wa_log", [])))
              for d in pending]
    return UnconfirmedVisits(date=day, total_visits=len(documents), visits=visits)


@router.get("/technician-performance", response_model=PerformanceReport)
async def technician_performance(days: int = Query(default=30, ge=7, le=365)) -> PerformanceReport:
    return await performance_report(days)


@router.get("/requests/{request_id}/suggestions", response_model=list[TechnicianSuggestion])
async def technician_suggestions(request_id: str) -> list[TechnicianSuggestion]:
    return await suggest_technicians(await find_request_or_404(request_id))


async def _bulk_slot_issues(technician: dict, requests: list) -> list[BulkSlotIssue]:
    """Slots that would exceed the technician's per-slot limit after assigning all selected visits."""
    limit = technician.get("max_per_slot", DEFAULT_MAX_PER_SLOT)
    incoming: dict[tuple[str, str], int] = {}
    for request in requests:
        if request.technician_id != technician["id"]:
            incoming[(request.preferred_date, request.time_slot)] = incoming.get((request.preferred_date, request.time_slot), 0) + 1
    issues = []
    for (date, slot), extra in sorted(incoming.items()):
        taken = await db.service_requests.count_documents({"technician_id": technician["id"], "preferred_date": date, "time_slot": slot, "status": {"$nin": sorted(CLOSED_STATUSES)}})
        if taken + extra > limit:
            issues.append(BulkSlotIssue(date=date, time_slot=slot, taken=taken, adding=extra, limit=limit))
    return issues


@router.post("/bulk-assign", response_model=BulkAssignResult)
async def bulk_assign(payload: BulkAssign) -> BulkAssignResult:
    """Assign many visits to one technician. Without `force`, full slots are reported (nothing changes) so the operator can confirm."""
    technician = await db.technicians.find_one({"id": payload.technician_id})
    if technician is None or not technician.get("active", True):
        raise HTTPException(status_code=400, detail="Teknisi tidak ditemukan atau nonaktif")
    requests, skipped = [], []
    for request_id in dict.fromkeys(payload.request_ids):
        try:
            request = await find_request_or_404(request_id)
        except HTTPException:
            skipped.append(f"{request_id[:8]}: tidak ditemukan")
            continue
        if request.status not in BULK_ASSIGNABLE:
            skipped.append(f"{request.request_code}: status {STATUS_LABELS[request.status].lower()}")
        elif await leave_on(technician["id"], request.preferred_date):
            skipped.append(f"{request.request_code}: {technician['name']} libur tanggal {request.preferred_date}")
        elif request.technician_id == technician["id"]:
            skipped.append(f"{request.request_code}: sudah ditugaskan ke {technician['name']}")
        else:
            requests.append(request)
    issues = await _bulk_slot_issues(technician, requests)
    if issues and not payload.force:
        return BulkAssignResult(assigned=[], skipped=skipped, slot_issues=issues, needs_confirmation=True)
    assigned = []
    for request in requests:
        try:
            await apply_status(request, "assigned", note=f"Ditugaskan ke {technician['name']}",
                               extra={"technician_id": technician["id"], "technician_name": technician["name"]})
            assigned.append(request.request_code)
        except HTTPException as exc:
            skipped.append(f"{request.request_code}: {exc.detail}")
    return BulkAssignResult(assigned=assigned, skipped=skipped, slot_issues=issues, needs_confirmation=False)


def _local(value: datetime | None) -> str:
    if value is None:
        return ""
    aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return aware.astimezone(JAKARTA).strftime("%Y-%m-%d %H:%M")


def _sheet(workbook: Workbook, title: str, headers: list[str], rows: list[list], first: bool = False):
    sheet = workbook.active if first else workbook.create_sheet()
    sheet.title = title
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(vertical="center")
    for row in rows:
        sheet.append(row)
    for index, header in enumerate(headers, start=1):
        width = max([len(str(header))] + [len(str(row[index - 1])) for row in rows if row[index - 1] is not None] or [10])
        sheet.column_dimensions[get_column_letter(index)].width = min(max(width + 2, 10), 60)
    sheet.freeze_panes = "A2"
    return sheet


@router.get("/reports/monthly.xlsx")
async def monthly_report(month: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")) -> Response:
    """One workbook for a calendar month (WIB): completed visits, ratings, warranty claims, per-technician summary."""
    year, mon = map(int, month.split("-"))
    start = datetime(year, mon, 1, tzinfo=JAKARTA)
    end = datetime(year + (mon == 12), mon % 12 + 1, 1, tzinfo=JAKARTA)
    start_utc, end_utc = start.astimezone(timezone.utc), end.astimezone(timezone.utc)

    def within(value: datetime | None) -> bool:
        if value is None:
            return False
        aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return start_utc <= aware < end_utc

    documents = await db.service_requests.find({
        "$or": [
            {"status_history": {"$elemMatch": {"status": "completed", "at": {"$gte": start_utc, "$lt": end_utc}}}},
            {"rating.created_at": {"$gte": start_utc, "$lt": end_utc}},
            {"warranty_claim.at": {"$gte": start_utc, "$lt": end_utc}},
        ]
    }).to_list(5000)
    requests = [normalise_request(document) for document in documents]

    completed = []
    for request in requests:
        done_at = next((event.at for event in reversed(request.status_history) if event.status == "completed"), None)
        if request.status == "completed" and within(done_at):
            completed.append((request, done_at))
    completed.sort(key=lambda item: item[1])
    rated = sorted([r for r in requests if r.rating and within(r.rating.created_at)], key=lambda r: r.rating.created_at)
    claims = sorted([r for r in requests if r.warranty_claim and within(r.warranty_claim.at)], key=lambda r: r.warranty_claim.at)

    workbook = Workbook()
    _sheet(workbook, "Kunjungan selesai", ["Kode", "Selesai (WIB)", "Pelanggan", "Telepon", "Alamat", "Layanan", "Masalah", "Jadwal", "Slot", "Teknisi", "Gratis", "Catatan pengerjaan", "Tanda tangan", "Rating", "Garansi s/d"], [
        [r.request_code, _local(at), r.customer_name, r.phone, r.address, r.category_name, r.issue, r.preferred_date, TIME_SLOT_LABELS[r.time_slot],
         r.technician_name or "", "Klaim garansi" if r.is_warranty else ("Ya" if r.is_free else ""), r.work_note,
         "Ya" if r.signature_photo_id else (f"Tidak: {r.signature_skip_reason}" if r.signature_skip_reason else "Tidak"),
         r.rating.stars if r.rating else "", _local(r.warranty_until)]
        for r, at in completed
    ], first=True)
    _sheet(workbook, "Penilaian", ["Kode", "Tanggal (WIB)", "Pelanggan", "Teknisi", "Bintang", "Ulasan", "Rendah", "Tindak lanjut"], [
        [r.request_code, _local(r.rating.created_at), r.customer_name, r.technician_name or "", r.rating.stars, r.rating.review,
         "Ya" if r.rating.stars <= 2 else "", (r.complaint_followup.note if r.complaint_followup else ("Belum" if r.rating.stars <= 2 else ""))]
        for r in rated
    ])
    claim_visits = {d["id"]: d for d in await db.service_requests.find({"id": {"$in": [r.warranty_claim.request_id for r in claims]}}).to_list(1000)}
    _sheet(workbook, "Klaim garansi", ["Kode asal", "Diklaim (WIB)", "Pelanggan", "Teknisi asal", "Keluhan", "Kode klaim", "Status klaim", "Teknisi klaim", "Jadwal klaim"], [
        [r.request_code, _local(r.warranty_claim.at), r.customer_name, r.technician_name or "", r.warranty_claim.description, r.warranty_claim.request_code,
         STATUS_LABELS.get(claim_visits.get(r.warranty_claim.request_id, {}).get("status", ""), ""),
         claim_visits.get(r.warranty_claim.request_id, {}).get("technician_name") or "",
         claim_visits.get(r.warranty_claim.request_id, {}).get("preferred_date", "")]
        for r in claims
    ])
    roster = await db.technicians.find({"deleted": {"$ne": True}}).sort("name", 1).to_list(200)
    summary = []
    for tech in roster:
        done = [r for r, _ in completed if r.technician_id == tech["id"]]
        stars = [r.rating.stars for r in rated if r.technician_id == tech["id"]]
        tech_claims = [r for r in claims if r.technician_id == tech["id"]]
        if done or stars or tech_claims or tech.get("active", True):
            summary.append([tech["name"], len(done), len(stars), round(sum(stars) / len(stars), 2) if stars else "", sum(s <= 2 for s in stars), len(tech_claims)])
    _sheet(workbook, "Ringkasan teknisi", ["Teknisi", "Kunjungan selesai", "Jumlah ulasan", "Rata-rata bintang", "Rating rendah", "Klaim garansi"], summary)

    buffer = io.BytesIO()
    workbook.save(buffer)
    return Response(
        content=buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="laporan-servisrumah-{month}.xlsx"'},
    )
