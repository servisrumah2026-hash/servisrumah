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


class AdUpdate(BaseModel):
    caption: str | None = Field(default=None, max_length=140)
    active: bool | None = None


class AdReorder(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=50)
