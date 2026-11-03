"""Staff phones register for push here; the user is always taken from the session, never from the body."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from lib.auth import get_current_user
from lib.db import db
from lib.push import send_to_user, vapid_keys
from models.service import utcnow

router = APIRouter(prefix="/push", tags=["push"])


class PushConfig(BaseModel):
    public_key: str
    devices: int


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=10)
    auth: str = Field(min_length=4)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=20, pattern=r"^https?://")
    keys: PushKeys


class PushEndpoint(BaseModel):
    endpoint: str


class PushTestResult(BaseModel):
    sent: int


@router.get("/config", response_model=PushConfig)
async def push_config(user: dict = Depends(get_current_user)) -> PushConfig:
    keys = await vapid_keys()
    return PushConfig(public_key=keys["public"], devices=await db.push_subscriptions.count_documents({"user_id": user["id"]}))


@router.post("/subscribe", response_model=PushConfig)
async def subscribe(payload: PushSubscriptionIn, user: dict = Depends(get_current_user)) -> PushConfig:
    # One phone belongs to one staff account: re-subscribing after a different login moves it.
    await db.push_subscriptions.update_one(
        {"endpoint": payload.endpoint},
        {"$set": {"user_id": user["id"], "keys": payload.keys.model_dump(), "updated_at": utcnow()}},
        upsert=True,
    )
    return await push_config(user)


@router.post("/unsubscribe", response_model=PushConfig)
async def unsubscribe(payload: PushEndpoint, user: dict = Depends(get_current_user)) -> PushConfig:
    await db.push_subscriptions.delete_one({"endpoint": payload.endpoint, "user_id": user["id"]})
    return await push_config(user)


@router.post("/test", response_model=PushTestResult)
async def test_push(user: dict = Depends(get_current_user)) -> PushTestResult:
    sent = await send_to_user(user["id"], "Notifikasi aktif", "HP ini akan menerima kabar pekerjaan baru dan perubahan jadwal.", "/teknisi?app=tim", "test")
    return PushTestResult(sent=sent)
