from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["superadmin", "operator", "technician"]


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


class TechnicianAccount(BaseModel):
    technician_id: str
    name: str
    phone: str
    specialty: str
    user_id: str | None
    email: str | None
    active: bool = True
    max_per_slot: int = 3


class AccountCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    specialty: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)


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


AccountAction = Literal["created", "reset_password", "deactivated", "activated", "password_changed", "capacity_changed"]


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
