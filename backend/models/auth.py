from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["operator", "technician"]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: Role
    technician_id: str | None = None


class TechnicianAccount(BaseModel):
    technician_id: str
    name: str
    phone: str
    specialty: str
    user_id: str | None
    email: str | None


class AccountCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    specialty: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)


class TemporaryPassword(BaseModel):
    email: str
    temporary_password: str
