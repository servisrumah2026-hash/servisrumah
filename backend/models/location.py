from typing import Literal

from pydantic import BaseModel, Field

from models.service import GeoPoint


class PlaceResult(BaseModel):
    """One address-search hit, used to drop the booking pin."""
    label: str
    lat: float
    lng: float


class MapsLinkResolve(BaseModel):
    url: str = Field(min_length=3, max_length=2000)


class LocationRequestCreate(BaseModel):
    address: str = Field(default="", max_length=500)


class LocationRequestCreated(BaseModel):
    token: str


class LocationRequestInfo(BaseModel):
    """Public view of a 'please share the location' link sent to the person at the house."""
    status: Literal["waiting", "shared", "expired"]
    address: str
    location: GeoPoint | None = None
