"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "status_checks": [IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")],
    "service_requests": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
        IndexModel([("preferred_date", ASCENDING), ("time_slot", ASCENDING)], name="date_slot"),
        IndexModel([("technician_id", ASCENDING), ("created_at", DESCENDING)], name="technician_created"),
        IndexModel([("parent_request_id", ASCENDING)], name="parent_request", sparse=True),
        IndexModel([("rating.stars", ASCENDING)], name="rating_stars", sparse=True),
        IndexModel([("payment.visit.external_id", ASCENDING)], name="visit_external_id", sparse=True),
        IndexModel([("payment.balance.external_id", ASCENDING)], name="balance_external_id", sparse=True),
        IndexModel([("payment.visit.created_at", DESCENDING)], name="visit_created", sparse=True),
        IndexModel(
            [("share_token", ASCENDING)],
            name="share_token",
            unique=True,
            partialFilterExpression={"share_token": {"$type": "string"}},
        ),
    ],
    "geocodes": [IndexModel([("address", ASCENDING)], name="address", unique=True)],
    "account_events": [
        IndexModel([("at", DESCENDING)], name="at_desc"),
        IndexModel([("technician_id", ASCENDING), ("at", DESCENDING)], name="technician_at"),
    ],
    "route_orders": [IndexModel([("technician_id", ASCENDING), ("date", ASCENDING)], name="technician_date", unique=True)],
    "notifications": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("request_id", ASCENDING), ("created_at", DESCENDING)], name="request_created"),
    ],
    "wa_inbound": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "promo_codes": [
        IndexModel([("code", ASCENDING)], name="code", unique=True),
        IndexModel([("phone_key", ASCENDING), ("origin", ASCENDING), ("created_at", DESCENDING)], name="winback_lookup"),
    ],
    "photos": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "technicians": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "users": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("email", ASCENDING)], name="email", unique=True),
        IndexModel([("role", ASCENDING), ("technician_id", ASCENDING)], name="role_technician"),
    ],
    "sessions": [
        IndexModel([("token", ASCENDING)], name="token", unique=True),
        IndexModel([("expires_at", ASCENDING)], name="expires_ttl", expireAfterSeconds=0),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
