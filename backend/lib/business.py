from lib.db import db
from models.business import DEFAULT_BUSINESS, BusinessProfile


async def get_business() -> BusinessProfile:
    document = await db.settings.find_one({"key": "business"}) or {}
    return BusinessProfile(**{**DEFAULT_BUSINESS, **{k: v for k, v in document.items() if k in DEFAULT_BUSINESS}})
