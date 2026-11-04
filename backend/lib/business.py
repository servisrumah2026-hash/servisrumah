from lib.db import db
from models.business import DEFAULT_BUSINESS, BusinessProfile


async def get_business() -> BusinessProfile:
    document = await db.settings.find_one({"key": "business"}) or {}
    data = {**DEFAULT_BUSINESS, **{k: v for k, v in document.items() if k in DEFAULT_BUSINESS}}
    if data["address"] == "Jl. Merdeka No. 10, Jakarta Pusat 10110":  # old template placeholder, never real
        data["address"] = ""
    if data["phone"] == "0812-3456-7890":
        data["phone"] = DEFAULT_BUSINESS["phone"]
    return BusinessProfile.model_construct(**data)
