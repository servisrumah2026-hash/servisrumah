"""Self-service "Daftar jadi teknisi": public application, reviewed by operator / super admin / assessor."""

from datetime import datetime
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field

from models.service import utcnow

Education = Literal["SD", "SMP", "SMA/SMK", "D1/D2/D3", "S1 atau lebih", "Lainnya"]
FileKind = Literal["selfie", "ktp", "ijazah", "sertifikat", "lainnya"]
ApplicationStatus = Literal["pending", "approved", "rejected"]
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class ApplicantFile(BaseModel):
    id: str
    kind: FileKind
    filename: str
    content_type: str
    size: int


class ApplicationCreate(BaseModel):
    name: str = Field(min_length=3, max_length=100)
    phone: str = Field(min_length=8, max_length=25, pattern=r"^[0-9+()\-\s]+$")
    email: str = Field(min_length=5, max_length=200, pattern=EMAIL_PATTERN)
    city: str = Field(min_length=3, max_length=100)
    specialties: list[str] = Field(min_length=1, max_length=8)
    experience_years: int = Field(ge=0, le=50)
    experience_story: str = Field(min_length=20, max_length=1500)
    education: Education
    trainings: str = Field(default="", max_length=1500)
    selfie_file_id: str
    ktp_file_id: str
    document_file_ids: list[str] = Field(default_factory=list, max_length=6)
    consent: bool


InterviewKind = Literal["wawancara", "uji_praktik", "wawancara_dan_uji"]
INTERVIEW_LABELS = {"wawancara": "Wawancara", "uji_praktik": "Uji praktik", "wawancara_dan_uji": "Wawancara & uji praktik"}
SCORE_CRITERIA = {"keahlian": "Keahlian teknis", "pengalaman": "Pengalaman", "komunikasi": "Komunikasi", "sikap": "Sikap & kerapian", "dokumen": "Kelengkapan dokumen"}


class InterviewSchedule(BaseModel):
    kind: InterviewKind
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    location: str = Field(min_length=3, max_length=200)
    note: str = Field(default="", max_length=500)


class Interview(InterviewSchedule):
    scheduled_by_name: str
    scheduled_at: datetime


class AssessmentScores(BaseModel):
    keahlian: int = Field(ge=1, le=5)
    pengalaman: int = Field(ge=1, le=5)
    komunikasi: int = Field(ge=1, le=5)
    sikap: int = Field(ge=1, le=5)
    dokumen: int = Field(ge=1, le=5)


class AssessmentInput(BaseModel):
    scores: AssessmentScores
    note: str = Field(default="", max_length=1000)


class Assessment(AssessmentInput):
    total: int  # 0–100 (average of the 1–5 scores × 20)
    by_name: str
    at: datetime


class RescheduleProposal(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    reason: str = Field(min_length=5, max_length=300)


class RescheduleRequest(RescheduleProposal):
    for_date: str  # the interview date they couldn't make
    at: datetime


class AttendanceMark(BaseModel):
    present: bool


class Attendance(AttendanceMark):
    by_name: str
    at: datetime


class TechnicianApplication(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    code: str
    name: str
    phone: str
    email: str
    city: str
    specialties: list[str]
    experience_years: int
    experience_story: str
    education: Education
    trainings: str = ""
    files: list[ApplicantFile] = Field(default_factory=list)
    status: ApplicationStatus = "pending"
    created_at: datetime = Field(default_factory=utcnow)
    reviewed_at: datetime | None = None
    reviewed_by_name: str | None = None
    review_note: str = ""
    technician_id: str | None = None
    notify_status: str = ""  # result of the decision email: "sent" or a short failure reason
    interview: Interview | None = None
    interview_reminded_for: str | None = None  # interview date the H-1 reminder was sent for
    interview_confirmed_for: str | None = None  # interview date the applicant pressed "Saya akan hadir" for
    reschedule_request: RescheduleRequest | None = None  # applicant asked for another time (cleared when re-scheduled)
    attendance: Attendance | None = None  # marked by the reviewer on/after the interview day (cleared when re-scheduled)
    assessment: Assessment | None = None


class ApplicationSubmitted(BaseModel):
    code: str
    message: str


class ApplicationDecision(BaseModel):
    note: str = Field(default="", max_length=500)


class StatusLookup(BaseModel):
    code: str = Field(min_length=4, max_length=20)
    email: str = Field(min_length=5, max_length=200)


class ApplicationStatusView(BaseModel):
    """What an applicant may see about their own application — no scores, no reviewer notes except a rejection reason."""
    code: str
    name: str
    status: ApplicationStatus
    stage: Literal["review", "interview", "decision", "approved", "rejected"]
    stage_label: str
    created_at: datetime
    interview: InterviewSchedule | None = None
    attendance_confirmed: bool = False
    reschedule_requested: bool = False
    rejection_note: str = ""


class AttendRequest(BaseModel):
    token: str = Field(min_length=16, max_length=100)


class RescheduleAsk(RescheduleProposal):
    token: str = Field(min_length=16, max_length=100)


class AttendResult(BaseModel):
    name: str
    code: str
    interview: InterviewSchedule
