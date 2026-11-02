from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field


TimeSlot = Literal["pagi", "siang", "sore"]
RequestStatus = Literal["pending", "assigned", "in_progress", "completed", "cancelled"]


class ServiceCategory(BaseModel):
    id: str
    name: str
    description: str
    price_estimate: str
    icon_key: str


class ServiceRequestCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=8, max_length=25)
    category_id: str
    issue: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=10, max_length=500)
    preferred_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_slot: TimeSlot
    notes: str = Field(default="", max_length=1000)


class ServiceRequest(ServiceRequestCreate):
    id: str = Field(default_factory=lambda: str(uuid4()))
    request_code: str = Field(default_factory=lambda: f"SRV-{uuid4().hex[:6].upper()}")
    category_name: str
    status: RequestStatus = "pending"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
