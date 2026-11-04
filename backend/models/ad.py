from datetime import datetime

from pydantic import BaseModel, Field


class AdItem(BaseModel):
    """One flyer image or short video in the homepage ad slider."""
    id: str
    kind: str  # "image" | "video"
    url: str
    caption: str = ""
    active: bool = True
    order: int = 0
    content_type: str
    size: int
    created_at: datetime
    starts_on: str | None = None  # YYYY-MM-DD (WIB), inclusive
    ends_on: str | None = None    # YYYY-MM-DD (WIB), inclusive
    schedule_status: str = "live"  # live | scheduled | ended | hidden
    opens: int = 0
    unique_viewers: int = 0


class AdUpdate(BaseModel):
    caption: str | None = Field(default=None, max_length=140)
    active: bool | None = None


class AdReorder(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=50)


class AdSchedule(BaseModel):
    starts_on: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    ends_on: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class AdView(BaseModel):
    session_id: str = Field(min_length=8, max_length=64, pattern="^[A-Za-z0-9-]+$")
