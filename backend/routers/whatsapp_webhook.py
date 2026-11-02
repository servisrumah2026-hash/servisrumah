"""Inbound WhatsApp (Meta Cloud API) webhook: customers reply SETUJU / TOLAK to approve or decline the cost estimate.

Env: WHATSAPP_VERIFY_TOKEN (any random string also typed in Meta → WhatsApp → Configuration),
     WHATSAPP_APP_SECRET (Meta app secret, verifies X-Hub-Signature-256). Callback URL: {APP_URL}/api/whatsapp/webhook
"""

import hashlib
import hmac
import json
import logging
import os
import re

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from pymongo.errors import DuplicateKeyError

from lib.db import db
from lib.payments import phone_key
from lib.service_requests import find_request_or_404
from lib.whatsapp import idr, send_text, spawn
from models.payment import EstimateDecision
from models.service import WaLogEntry, utcnow

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])
logger = logging.getLogger(__name__)
APPROVE_WORDS = {"SETUJU", "YA", "OK", "LANJUT"}
DECLINE_WORDS = {"TOLAK", "TIDAK", "BATAL"}


@router.get("/webhook")
async def verify(mode: str | None = Query(default=None, alias="hub.mode"), token: str | None = Query(default=None, alias="hub.verify_token"),
                 challenge: str | None = Query(default=None, alias="hub.challenge")) -> PlainTextResponse:
    expected = os.environ.get("WHATSAPP_VERIFY_TOKEN", "")
    if mode == "subscribe" and expected and hmac.compare_digest(token or "", expected):
        return PlainTextResponse(challenge or "")
    raise HTTPException(status_code=403, detail="Verifikasi gagal")


def _signature_ok(raw: bytes, header: str | None) -> bool:
    secret = os.environ.get("WHATSAPP_APP_SECRET", "")
    if not secret or not header:
        return False
    expected = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header)


def parse_reply(text: str) -> tuple[bool | None, str]:
    """(approve?, reason). None when the message isn't a decision."""
    words = re.sub(r"[^A-Za-z ]", " ", text).upper().split()
    if not words:
        return None, ""
    if words[0] in APPROVE_WORDS:
        return True, ""
    if words[0] in DECLINE_WORDS:
        return False, text.split(maxsplit=1)[1].strip()[:300] if len(text.split(maxsplit=1)) > 1 else ""
    return None, ""


PRESENCE_WORDS = {"HADIR", "ADA"}


async def handle_presence(key: str, text: str) -> str:
    """Reply HADIR → confirm presence on the sender's next not-yet-started visit (today or later)."""
    from lib.dates import today_iso
    from lib.service_requests import notify, normalise_request

    candidates = await db.service_requests.find({"phone": {"$regex": re.escape(key[-4:])}, "status": {"$in": ["pending", "accepted", "assigned"]},
                                                 "preferred_date": {"$gte": today_iso("Asia/Jakarta")}}).sort("preferred_date", 1).to_list(20)
    document = next((d for d in candidates if phone_key(d["phone"]) == key), None)
    if document is None:
        return "Terima kasih. Saat ini tidak ada jadwal kunjungan yang perlu dikonfirmasi."
    entry = WaLogEntry(kind="presence", status="received", detail=text[:80]).model_dump()
    if document.get("presence_confirmed_at") is None:
        await db.service_requests.update_one({"id": document["id"]}, {"$set": {"presence_confirmed_at": utcnow()}, "$push": {"wa_log": entry}})
        await notify(normalise_request(document), "Kehadiran dikonfirmasi", "Terima kasih! Teknisi kami tahu Anda ada di rumah saat kunjungan.")
    return f"Terima kasih! Kehadiran untuk kunjungan {document['request_code']} sudah kami catat. Teknisi akan datang sesuai jadwal."


async def handle_reply(sender: str, text: str) -> str:
    """HADIR → presence; otherwise apply the decision to the sender's newest order awaiting estimate approval. Returns the reply text."""
    from routers.payments import decide_estimate

    key = phone_key(sender)
    first_word = (re.sub(r"[^A-Za-z ]", " ", text).upper().split() or [""])[0]
    if first_word in PRESENCE_WORDS:
        return await handle_presence(key, text)
    approve, reason = parse_reply(text)
    candidates = await db.service_requests.find({"phone": {"$regex": re.escape(key[-4:])}, "payment.estimate.decision": "pending"}).sort("created_at", -1).to_list(20)
    document = next((d for d in candidates if phone_key(d["phone"]) == key), None)
    if document is None:
        return "Terima kasih atas pesan Anda. Saat ini tidak ada rincian biaya yang menunggu persetujuan. Untuk bantuan, buka aplikasi ServisRumah."
    await db.service_requests.update_one({"id": document["id"]}, {"$push": {"wa_log": WaLogEntry(kind="reply", status="received", detail=text[:80]).model_dump()}})
    if approve is None:
        return f"Untuk pesanan {document['request_code']}, balas *SETUJU* untuk melanjutkan perbaikan atau *TOLAK* bila tidak dilanjutkan."
    try:
        updated = await decide_estimate(document["id"], EstimateDecision(approve=approve, reason=reason))
    except HTTPException as exc:
        return f"Pesanan {document['request_code']}: {exc.detail}."
    if approve:
        due = updated.payment.balance_due if updated.payment else 0
        return f"Terima kasih! Perbaikan {updated.request_code} disetujui. " + (f"Sisa tagihan {idr(due)} bisa dibayar dari aplikasi." if due else "Tidak ada sisa tagihan.")
    return f"Baik, perbaikan {updated.request_code} tidak dilanjutkan. Biaya kunjungan menjadi pengganti transport teknisi. Terima kasih."


@router.post("/webhook")
async def inbound(request: Request) -> dict[str, bool]:
    raw = await request.body()
    if not _signature_ok(raw, request.headers.get("x-hub-signature-256")):
        raise HTTPException(status_code=401, detail="Signature tidak valid")
    payload = json.loads(raw or b"{}")
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            for message in change.get("value", {}).get("messages", []):
                sender, message_id = message.get("from"), message.get("id")
                text = (message.get("text") or {}).get("body") or (message.get("button") or {}).get("text") \
                    or ((message.get("interactive") or {}).get("button_reply") or {}).get("title")
                if not (sender and message_id and text):
                    continue
                try:  # Meta retries deliveries: process each message id once
                    await db.wa_inbound.insert_one({"id": message_id, "from": sender})
                except DuplicateKeyError:
                    continue
                reply = await handle_reply(sender, text)
                spawn(send_text(sender, reply))
    return {"ok": True}
