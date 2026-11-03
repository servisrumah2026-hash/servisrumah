from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["superadmin", "operator", "technician", "assessor"]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: Role
    technician_id: str | None = None
    must_change_password: bool = False
    photo_url: str | None = None
    needs_welcome: bool = False  # technician hasn't finished the first-login guide yet


class TechnicianAccount(BaseModel):
    technician_id: str
    name: str
    phone: str
    specialty: str
    user_id: str | None
    email: str | None
    active: bool = True
    max_per_slot: int = 3
    photo_url: str | None = None
    locked_until: datetime | None = None  # set while login is blocked after too many wrong passwords


class AccountCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    specialty: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(default="", max_length=200)  # empty → the standard initial password from staff access settings


class AccountCreated(BaseModel):
    account: TechnicianAccount
    login_url: str
    initial_password: str
    whatsapp: str  # "sent" | "skipped" (WhatsApp not configured) | reason it failed


class PhotoUpdate(BaseModel):
    photo_id: str | None = None  # None removes the photo


LOGIN_PATH_PATTERN = r"^[a-z0-9][a-z0-9-]{4,39}$"


class StaffAccess(BaseModel):
    login_path: str | None = Field(default=None, pattern=LOGIN_PATH_PATTERN)  # None → the standard /teknisi/login
    default_password: str = Field(min_length=8, max_length=100)
    # e.g. "tim.servisrumah.com": staff log in only there; on the main domain the login is hidden everywhere
    staff_host: str | None = Field(default=None, max_length=120, pattern=r"^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$")


class StaffAccessView(StaffAccess):
    login_url: str
    staff_host_live_at: datetime | None = None  # first visit seen on the staff subdomain → secret path closed everywhere


class LoginGate(BaseModel):
    allowed: bool
    staff_host: bool = False  # this browser is on the staff subdomain: "/" is the staff login
    brand_name: str = ""  # only filled on the staff subdomain (team-branded login page)
    logo_url: str | None = None


class TemporaryPassword(BaseModel):
    email: str
    temporary_password: str


class ChangePassword(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=8, max_length=200)


class DeactivateAccount(BaseModel):
    release_active_visits: bool = True


class DeactivateResult(BaseModel):
    account: TechnicianAccount
    released_visits: int
    reassigned_visits: int = 0  # of the released visits, how many went straight to another technician


AccountAction = Literal["created", "reset_password", "deactivated", "activated", "password_changed", "capacity_changed", "unlocked", "email_changed", "profile_changed", "deleted"]


class TechnicianProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    specialty: str = Field(min_length=2, max_length=100)


class BulkDelete(BaseModel):
    technician_ids: list[str] = Field(min_length=1, max_length=100)


class DeleteResult(BaseModel):
    technician_id: str
    name: str
    released_visits: int
    reassigned_visits: int


class CapacityUpdate(BaseModel):
    max_per_slot: int = Field(ge=1, le=10)


class AccountEvent(BaseModel):
    id: str
    technician_id: str
    technician_name: str
    action: AccountAction
    actor_name: str
    detail: str = ""
    at: datetime


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)


class ForgotPasswordResult(BaseModel):
    message: str


class EmailUpdate(BaseModel):
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
