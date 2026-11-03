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


class ApplicationSubmitted(BaseModel):
    code: str
    message: str


class ApplicationDecision(BaseModel):
    note: str = Field(default="", max_length=500)
