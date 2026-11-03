"""Technician applications. Submitting and uploading are public; everything else needs a reviewer.
Applicant documents (KTP etc.) live in their own collection and are only served to reviewers."""

import secrets
from datetime import timezone
from uuid import uuid4

from bson import Binary
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile

from lib.auth import require_reviewer
from lib.db import db
from lib.staff_access import get_staff_access, login_url
from models.application import (
    INTERVIEW_LABELS,
    Assessment,
    AssessmentInput,
    Interview,
    InterviewSchedule,
    ApplicationStatusView,
    AttendRequest,
    AttendanceMark,
    Attendance,
    RescheduleAsk,
    RescheduleRequest,
    AttendResult,
    StatusLookup,
    ApplicantFile,
    ApplicationCreate,
    ApplicationDecision,
    ApplicationStatus,
    ApplicationSubmitted,
    FileKind,
    TechnicianApplication,
)
from models.service import utcnow

router = APIRouter(prefix="/applications", tags=["applications"])
Reviewer = Depends(require_reviewer)

MAX_FILE_BYTES = 5 * 1024 * 1024
FILE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"}
IMAGE_ONLY = {"selfie", "ktp"}


def _aware(value):
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


def _view(document: dict) -> TechnicianApplication:
    document = {**document, "created_at": _aware(document.get("created_at")), "reviewed_at": _aware(document.get("reviewed_at"))}
    if document.get("interview"):
        document["interview"] = {**document["interview"], "scheduled_at": _aware(document["interview"].get("scheduled_at"))}
    for key in ("reschedule_request", "attendance"):
        if document.get(key):
            document[key] = {**document[key], "at": _aware(document[key].get("at"))}
    if document.get("assessment"):
        document["assessment"] = {**document["assessment"], "at": _aware(document["assessment"].get("at"))}
    return TechnicianApplication(**document)


async def _code() -> str:
    count = await db.technician_applications.count_documents({})
    return f"DFT-{count + 1:04d}"


@router.post("/files", response_model=ApplicantFile)
async def upload_file(file: UploadFile = File(...), kind: FileKind = Form(...)) -> ApplicantFile:
    content_type = (file.content_type or "").lower()
    if content_type not in FILE_TYPES or (kind in IMAGE_ONLY and content_type == "application/pdf"):
        raise HTTPException(status_code=400, detail="Format tidak didukung. Foto: JPG/PNG/WEBP/HEIC; dokumen juga boleh PDF")
    data = await file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran file maksimal 5 MB")
    if not data:
        raise HTTPException(status_code=400, detail="File kosong")
    meta = ApplicantFile(id=str(uuid4()), kind=kind, filename=(file.filename or kind)[:120], content_type=content_type, size=len(data))
    await db.applicant_files.insert_one({**meta.model_dump(), "data": Binary(data), "application_id": None, "created_at": utcnow()})
    return meta


@router.post("", response_model=ApplicationSubmitted)
async def submit(payload: ApplicationCreate) -> ApplicationSubmitted:
    if not payload.consent:
        raise HTTPException(status_code=422, detail="Centang persetujuan penggunaan data untuk melanjutkan")
    email = payload.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email ini sudah terdaftar sebagai akun tim. Gunakan email lain atau masuk ke panel.")
    if await db.technician_applications.find_one({"status": "pending", "$or": [{"email": email}, {"phone": payload.phone.strip()}]}):
        raise HTTPException(status_code=409, detail="Pendaftaran dengan email atau nomor ini sedang ditinjau. Mohon tunggu kabar dari kami.")

    wanted = {payload.selfie_file_id: "selfie", payload.ktp_file_id: "ktp", **{fid: None for fid in payload.document_file_ids}}
    files = await db.applicant_files.find({"id": {"$in": list(wanted)}, "application_id": None}, {"data": 0, "_id": 0}).to_list(10)
    by_id = {f["id"]: f for f in files}
    for file_id, kind in wanted.items():
        if file_id not in by_id or (kind and by_id[file_id]["kind"] != kind):
            raise HTTPException(status_code=400, detail="Ada file yang belum terunggah dengan benar. Unggah ulang lalu kirim lagi.")

    application = TechnicianApplication(
        code=await _code(),
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=email,
        city=payload.city.strip(),
        specialties=[s.strip() for s in payload.specialties if s.strip()][:8],
        experience_years=payload.experience_years,
        experience_story=payload.experience_story.strip(),
        education=payload.education,
        trainings=payload.trainings.strip(),
        files=[ApplicantFile(**{k: by_id[fid][k] for k in ("id", "kind", "filename", "content_type", "size")}) for fid in wanted],
    )
    await db.technician_applications.insert_one(application.model_dump())
    await db.applicant_files.update_many({"id": {"$in": list(wanted)}}, {"$set": {"application_id": application.id}})

    from lib.email import send_application_received
    from lib.push import push_reviewers

    try:
        await send_application_received(email, application.name, application.code)
    except (RuntimeError, ValueError):
        pass  # the application is saved either way; the confirmation email is a courtesy
    push_reviewers(f"Pendaftar teknisi baru · {application.code}", f"{application.name}, {application.city} · {', '.join(application.specialties)}. Tinjau di tab Pendaftar.")
    return ApplicationSubmitted(code=application.code, message="Pendaftaran terkirim. Kami tinjau dalam 1–3 hari kerja dan kabari lewat email.")


@router.post("/status", response_model=ApplicationStatusView)
async def check_status(payload: StatusLookup) -> ApplicationStatusView:
    """Public: the applicant needs both their number and email, so nobody can browse other people's results."""
    document = await db.technician_applications.find_one({"code": payload.code.strip().upper(), "email": payload.email.strip().lower()}, {"_id": 0})
    if document is None:
        raise HTTPException(status_code=404, detail="Nomor pendaftaran dan email tidak cocok. Periksa lagi email konfirmasi Anda.")
    app = _view(document)
    if app.status == "approved":
        stage, label = "approved", "Disetujui — data login sudah dikirim ke email Anda"
    elif app.status == "rejected":
        stage, label = "rejected", "Belum dapat diterima"
    elif app.assessment:
        stage, label = "decision", "Penilaian selesai, menunggu keputusan akhir"
    elif app.interview and app.reschedule_request and app.reschedule_request.for_date == app.interview.date:
        stage, label = "interview", "Permintaan jadwal lain sedang ditinjau"
    elif app.interview:
        stage, label = "interview", f"{INTERVIEW_LABELS[app.interview.kind]} sudah dijadwalkan"
    else:
        stage, label = "review", "Data & dokumen sedang ditinjau"
    interview = InterviewSchedule(**app.interview.model_dump(include={"kind", "date", "time", "location", "note"})) if app.interview and app.status == "pending" else None
    return ApplicationStatusView(code=app.code, name=app.name.split()[0], status=app.status, stage=stage, stage_label=label, created_at=app.created_at,
                                 interview=interview, attendance_confirmed=bool(interview and app.interview_confirmed_for == interview.date),
                                 reschedule_requested=bool(interview and app.reschedule_request and app.reschedule_request.for_date == interview.date),
                                 rejection_note=app.review_note if app.status == "rejected" else "")


@router.post("/attend", response_model=AttendResult)
async def confirm_attendance(payload: AttendRequest) -> AttendResult:
    """Public, from the email button: the secret token identifies the applicant; confirms the *current* interview date."""
    from lib.dates import today_iso

    document = await db.technician_applications.find_one({"attend_token": payload.token, "status": "pending"}, {"_id": 0})
    if document is None or not document.get("interview"):
        raise HTTPException(status_code=404, detail="Tautan konfirmasi tidak berlaku lagi. Cek status pendaftaran Anda untuk jadwal terbaru.")
    interview = document["interview"]
    if interview["date"] < today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=410, detail="Jadwal ini sudah lewat")
    if document.get("interview_confirmed_for") != interview["date"]:
        await db.technician_applications.update_one({"id": document["id"]}, {"$set": {"reschedule_request": None}})
        await db.technician_applications.update_one({"id": document["id"]}, {"$set": {"interview_confirmed_for": interview["date"], "interview_confirmed_at": utcnow()}})
        from lib.push import push_reviewers

        push_reviewers(f"Pendaftar konfirmasi hadir · {document['code']}", f"{document['name']} akan hadir {interview['date']} pukul {interview['time']}.", f"attend-{document['id']}")
    return AttendResult(name=document["name"].split()[0], code=document["code"], interview=InterviewSchedule(**{k: interview[k] for k in ("kind", "date", "time", "location", "note")}))


@router.post("/reschedule-request", response_model=AttendResult)
async def request_reschedule(payload: RescheduleAsk) -> AttendResult:
    """Public, from the email link: the applicant can't make it and proposes another time. Reviewers decide."""
    from lib.dates import today_iso

    document = await db.technician_applications.find_one({"attend_token": payload.token, "status": "pending"}, {"_id": 0})
    if document is None or not document.get("interview"):
        raise HTTPException(status_code=404, detail="Tautan tidak berlaku lagi. Cek status pendaftaran Anda untuk jadwal terbaru.")
    if payload.date <= today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Usulkan tanggal mulai besok")
    interview = document["interview"]
    ask = RescheduleRequest(date=payload.date, time=payload.time, reason=payload.reason.strip(), for_date=interview["date"], at=utcnow())
    await db.technician_applications.update_one({"id": document["id"]}, {"$set": {"reschedule_request": ask.model_dump(), "interview_confirmed_for": None}})
    from lib.push import push_reviewers

    push_reviewers(f"Minta jadwal lain · {document['code']}", f"{document['name']} tidak bisa {interview['date']} {interview['time']}. Usul {payload.date} {payload.time}: {ask.reason[:60]}", f"resched-{document['id']}")
    return AttendResult(name=document["name"].split()[0], code=document["code"], interview=InterviewSchedule(**{k: interview[k] for k in ("kind", "date", "time", "location", "note")}))


@router.get("", response_model=list[TechnicianApplication], dependencies=[Reviewer])
async def list_applications(status: ApplicationStatus | None = Query(default=None)) -> list[TechnicianApplication]:
    query = {"status": status} if status else {}
    return [_view(d) for d in await db.technician_applications.find(query, {"_id": 0}).sort("created_at", -1).to_list(300)]


@router.get("/files/{file_id}", dependencies=[Reviewer])
async def get_file(file_id: str) -> Response:
    document = await db.applicant_files.find_one({"id": file_id, "application_id": {"$ne": None}})
    if document is None:
        raise HTTPException(status_code=404, detail="File tidak ditemukan")
    return Response(content=bytes(document["data"]), media_type=document["content_type"],
                    headers={"Cache-Control": "private, no-store", "Content-Disposition": f'inline; filename="{document["filename"]}"'})


async def _pending_or_error(application_id: str) -> dict:
    document = await db.technician_applications.find_one({"id": application_id}, {"_id": 0})
    if document is None:
        raise HTTPException(status_code=404, detail="Pendaftaran tidak ditemukan")
    if document["status"] != "pending":
        raise HTTPException(status_code=409, detail="Pendaftaran ini sudah diputuskan")
    return document


@router.post("/{application_id}/interview", response_model=TechnicianApplication)
async def schedule_interview(application_id: str, payload: InterviewSchedule, reviewer: dict = Reviewer) -> TechnicianApplication:
    document = await _pending_or_error(application_id)
    from lib.dates import today_iso

    if payload.date < today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Pilih tanggal hari ini atau setelahnya")
    interview = Interview(**payload.model_dump(), scheduled_by_name=reviewer["name"], scheduled_at=utcnow())
    token = document.get("attend_token") or secrets.token_urlsafe(24)
    # A new date needs a fresh "Saya akan hadir"; the old confirmation stays tied to the old date.
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"interview": interview.model_dump(), "attend_token": token, "reschedule_request": None, "attendance": None}})
    from lib.email import send_application_interview

    try:
        await send_application_interview(document["email"], document["name"], document["code"], INTERVIEW_LABELS[payload.kind], payload.date, payload.time, payload.location, payload.note,
                                         attend_token=token)
        notify = "sent"
    except (RuntimeError, ValueError) as exc:
        notify = f"email gagal: {exc}"
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"notify_status": notify}})
    return _view(await db.technician_applications.find_one({"id": application_id}, {"_id": 0}))


@router.post("/{application_id}/attendance", response_model=TechnicianApplication)
async def mark_attendance(application_id: str, payload: AttendanceMark, reviewer: dict = Reviewer) -> TechnicianApplication:
    """On (or after) the interview day the reviewer records whether the applicant actually came."""
    from lib.dates import today_iso

    document = await _pending_or_error(application_id)
    interview = document.get("interview")
    if not interview:
        raise HTTPException(status_code=400, detail="Belum ada jadwal wawancara")
    if interview["date"] > today_iso("Asia/Jakarta"):
        raise HTTPException(status_code=400, detail="Kehadiran baru bisa ditandai pada hari wawancara")
    mark = Attendance(present=payload.present, by_name=reviewer["name"], at=utcnow())
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"attendance": mark.model_dump()}})
    return _view(await db.technician_applications.find_one({"id": application_id}, {"_id": 0}))


@router.post("/{application_id}/assessment", response_model=TechnicianApplication)
async def save_assessment(application_id: str, payload: AssessmentInput, reviewer: dict = Reviewer) -> TechnicianApplication:
    document = await _pending_or_error(application_id)
    if not document.get("interview"):
        raise HTTPException(status_code=400, detail="Jadwalkan wawancara atau uji praktik dulu sebelum memberi skor")
    if not (document.get("attendance") or {}).get("present"):
        raise HTTPException(status_code=400, detail="Tandai pendaftar hadir di hari wawancara dulu sebelum memberi skor")
    values = list(payload.scores.model_dump().values())
    assessment = Assessment(**payload.model_dump(), total=round(sum(values) / len(values) * 20), by_name=reviewer["name"], at=utcnow())
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"assessment": assessment.model_dump()}})
    return _view(await db.technician_applications.find_one({"id": application_id}, {"_id": 0}))


@router.post("/{application_id}/approve", response_model=TechnicianApplication)
async def approve(application_id: str, payload: ApplicationDecision, request: Request, reviewer: dict = Reviewer) -> TechnicianApplication:
    document = await _pending_or_error(application_id)
    if not document.get("interview") or not document.get("assessment"):
        raise HTTPException(status_code=400, detail="Jadwalkan wawancara/uji praktik dan isi skor penilaian sebelum menyetujui")
    if await db.users.find_one({"email": document["email"]}):
        raise HTTPException(status_code=409, detail="Email pendaftar sudah dipakai akun lain. Tolak pendaftaran ini atau minta email lain.")
    # Claim it first so two reviewers can't both create an account.
    claimed = await db.technician_applications.update_one({"id": application_id, "status": "pending"},
                                                          {"$set": {"status": "approved", "reviewed_at": utcnow(), "reviewed_by_name": reviewer["name"], "review_note": payload.note.strip()}})
    if claimed.modified_count == 0:
        raise HTTPException(status_code=409, detail="Pendaftaran ini sudah diputuskan")

    photo_id = None
    selfie = next((f for f in document["files"] if f["kind"] == "selfie"), None)
    if selfie:
        raw = await db.applicant_files.find_one({"id": selfie["id"]})
        if raw:
            photo_id = f"applicant-{selfie['id']}"
            await db.photos.update_one({"id": photo_id}, {"$setOnInsert": {"id": photo_id, "content_type": raw["content_type"], "size": raw["size"], "data": raw["data"], "created_at": utcnow()}}, upsert=True)

    from routers.accounts import provision_technician

    password = (await get_staff_access()).default_password
    technician_id = await provision_technician(document["name"], document["phone"], ", ".join(document["specialties"]), document["email"], password, reviewer,
                                               photo_id=photo_id, note=f"Dari pendaftaran {document['code']} · disetujui {reviewer['name']}")
    url = await login_url(request)
    from lib.email import send_application_approved
    from lib.whatsapp import send_staff_welcome

    try:
        await send_application_approved(document["email"], document["name"], document["email"], password, url)
        notify = "sent"
    except (RuntimeError, ValueError) as exc:
        notify = f"email gagal: {exc}"
    await send_staff_welcome(document["phone"], document["name"], url, document["email"], password)
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"technician_id": technician_id, "notify_status": notify}})
    return _view(await db.technician_applications.find_one({"id": application_id}, {"_id": 0}))


@router.post("/{application_id}/reject", response_model=TechnicianApplication)
async def reject(application_id: str, payload: ApplicationDecision, reviewer: dict = Reviewer) -> TechnicianApplication:
    document = await _pending_or_error(application_id)
    note = payload.note.strip()
    if len(note) < 5:
        raise HTTPException(status_code=422, detail="Tulis alasan penolakan (minimal 5 huruf) agar pendaftar tahu apa yang perlu diperbaiki")
    claimed = await db.technician_applications.update_one({"id": application_id, "status": "pending"},
                                                          {"$set": {"status": "rejected", "reviewed_at": utcnow(), "reviewed_by_name": reviewer["name"], "review_note": note}})
    if claimed.modified_count == 0:
        raise HTTPException(status_code=409, detail="Pendaftaran ini sudah diputuskan")
    from lib.email import send_application_rejected

    try:
        await send_application_rejected(document["email"], document["name"], note)
        notify = "sent"
    except (RuntimeError, ValueError) as exc:
        notify = f"email gagal: {exc}"
    await db.technician_applications.update_one({"id": application_id}, {"$set": {"notify_status": notify}})
    return _view(await db.technician_applications.find_one({"id": application_id}, {"_id": 0}))
