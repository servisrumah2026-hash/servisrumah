"""Public business contact data for the website (footer, WhatsApp buttons, Google structured data)."""
from fastapi import APIRouter

from lib.business import get_business
from models.business import PublicBusiness, hours_label

router = APIRouter()


@router.get("/business", response_model=PublicBusiness)
async def public_business() -> PublicBusiness:
    info = await get_business()
    return PublicBusiness(
        **info.model_dump(exclude={"logo_photo_id"}),
        hours_label=hours_label(info.days_label, info.opens, info.closes),
    )
