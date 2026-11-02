from pydantic import BaseModel, Field

DEFAULT_BUSINESS = {
    "name": "ServisRumah",
    "address": "Jl. Merdeka No. 10, Jakarta Pusat 10110",
    "phone": "0812-3456-7890",
    "logo_photo_id": None,
}


class BusinessProfile(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    address: str = Field(min_length=5, max_length=200)
    phone: str = Field(min_length=6, max_length=30)
    logo_photo_id: str | None = None


class BulkAssign(BaseModel):
    request_ids: list[str] = Field(min_length=1, max_length=100)
    technician_id: str
    force: bool = False


class BulkSlotIssue(BaseModel):
    date: str
    time_slot: str
    taken: int
    adding: int
    limit: int


class BulkAssignResult(BaseModel):
    assigned: list[str]
    skipped: list[str]
    slot_issues: list[BulkSlotIssue]
    needs_confirmation: bool


class SlotLoad(BaseModel):
    taken: int
    limit: int
    full: bool
