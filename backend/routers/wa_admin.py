"""Super admin: WhatsApp gateway settings, editable automatic messages, test send and outbox."""
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query

from lib import wa_gateway, wa_notify
from lib.auth import require_superadmin
from lib.db import db
from lib.whatsapp import whatsapp_configured
from models.wa import WaCcContact, WaCcContactInput, WaQuickMessageSet, WaGatewayConfig, WaGatewayStatus, WaOutboxEntry, WaTemplate, WaTemplateUpdate, WaTest, WaTestResult

JAKARTA = ZoneInfo("Asia/Jakarta")
router = APIRouter(prefix="/superadmin/whatsapp", tags=["superadmin"], dependencies=[Depends(require_superadmin)])


async def _status() -> WaGatewayStatus:
    config = await wa_gateway.get_config()
    return WaGatewayStatus(**config.model_dump(), token_set=bool(wa_gateway.token()), ready=wa_gateway.is_ready(config),
                           meta_fallback=whatsapp_configured())


@router.get("/gateway", response_model=WaGatewayStatus)
async def get_gateway() -> WaGatewayStatus:
    return await _status()


@router.put("/gateway", response_model=WaGatewayStatus)
async def update_gateway(payload: WaGatewayConfig) -> WaGatewayStatus:
    if payload.enabled and not payload.send_url:
        raise HTTPException(status_code=400, detail="Isi alamat API pengiriman dulu sebelum mengaktifkan")
    await db.settings.update_one({"key": "wa_gateway"}, {"$set": {"key": "wa_gateway", **payload.model_dump()}}, upsert=True)
    return await _status()


@router.post("/test", response_model=WaTestResult)
async def test_send(payload: WaTest) -> WaTestResult:
    config = await wa_gateway.get_config()
    if not config.send_url:
        return WaTestResult(ok=False, detail="Alamat API pengiriman belum diisi")
    if not wa_gateway.token():
        return WaTestResult(ok=False, detail="Token gateway (WA_GATEWAY_TOKEN) belum diisi")
    text = payload.text.strip() or "Tes WhatsApp dari ServisRumah ✅ Bila pesan ini masuk, notifikasi otomatis siap dipakai."
    # A test works even while "Aktif" is off, so the owner can verify before switching on.
    ok, detail = await wa_gateway.send(payload.phone, text, config.model_copy(update={"enabled": True}))
    await db.wa_outbox.insert_one({"event": "test", "to": wa_gateway.mask(payload.phone), "phone_digits": wa_gateway.digits(payload.phone), "status": "sent" if ok else "failed",
                                   "detail": detail, "request_code": "", "at": datetime.now(timezone.utc)})
    return WaTestResult(ok=ok, detail="Diterima penyedia — cek HP tujuan" if ok else detail)


@router.get("/templates", response_model=list[WaTemplate])
async def list_templates() -> list[WaTemplate]:
    current = await wa_notify.templates()
    return [WaTemplate(event=event, label=label, audience=audience, when=when, enabled=current[event]["enabled"], text=current[event]["text"],
                       default_text=default, placeholders=wa_notify.PLACEHOLDERS[audience])
            for event, (label, audience, when, default) in wa_notify.EVENTS.items()]


@router.put("/templates/{event}", response_model=WaTemplate)
async def update_template(event: str, payload: WaTemplateUpdate) -> WaTemplate:
    if event not in wa_notify.EVENTS:
        raise HTTPException(status_code=404, detail="Jenis pesan tidak dikenal")
    await db.settings.update_one({"key": "wa_templates"}, {"$set": {"key": "wa_templates", f"events.{event}": payload.model_dump()}}, upsert=True)
    return next(t for t in await list_templates() if t.event == event)


@router.get("/outbox", response_model=list[WaOutboxEntry])
async def outbox(
    q: str = Query(default="", max_length=60, description="nama pelanggan, no. HP atau kode pesanan"),
    status: str = Query(default="", pattern=r"^(|sent|failed|skipped)$"),
    technician: str = Query(default="", max_length=60),
    date_from: str = Query(default="", pattern=r"^(|\d{4}-\d{2}-\d{2})$"),
    date_to: str = Query(default="", pattern=r"^(|\d{4}-\d{2}-\d{2})$"),
) -> list[WaOutboxEntry]:
    labels = {event: spec[0] for event, spec in wa_notify.EVENTS.items()} | {"test": "Pesan uji", "manual": "Pesan manual"}
    query: dict = {}
    if status:
        query["status"] = status
    if date_from or date_to:
        at: dict = {}
        if date_from:  # WIB calendar days → UTC instants
            at["$gte"] = datetime.fromisoformat(date_from).replace(tzinfo=JAKARTA).astimezone(timezone.utc)
        if date_to:
            at["$lt"] = (datetime.fromisoformat(date_to) + timedelta(days=1)).replace(tzinfo=JAKARTA).astimezone(timezone.utc)
        query["at"] = at
    term, tech = q.strip(), technician.strip()
    if term or tech:
        request_filter: dict = {}
        if tech:
            request_filter["technician_name"] = {"$regex": re.escape(tech), "$options": "i"}
        or_rows: list[dict] = []
        if term:
            digits = re.sub(r"\D", "", term)
            local = digits[2:] if digits.startswith("62") else digits.lstrip("0")
            ors: list[dict] = [{"customer_name": {"$regex": re.escape(term), "$options": "i"}}, {"request_code": {"$regex": re.escape(term), "$options": "i"}}]
            if len(local) >= 4:
                ors.append({"phone": {"$regex": "\\D*".join(local)}})
                or_rows.append({"phone_digits": {"$regex": re.escape(local)}})
            request_filter["$or"] = ors
        codes = [row["request_code"] async for row in db.service_requests.find(request_filter, {"_id": 0, "request_code": 1}).limit(2000)]
        or_rows.insert(0, {"request_code": {"$in": codes}})
        query["$or"] = or_rows if not tech else [{"request_code": {"$in": codes}}]
    rows = await db.wa_outbox.find(query, {"_id": 0}).sort("at", -1).to_list(200 if query else 30)
    found = {row["request_code"] for row in rows if row.get("request_code")}
    info = {doc["request_code"]: doc async for doc in db.service_requests.find(
        {"request_code": {"$in": list(found)}}, {"_id": 0, "request_code": 1, "customer_name": 1, "phone": 1, "technician_name": 1})}
    return [WaOutboxEntry(**{k: v for k, v in row.items() if k != "phone_digits"}, label=labels.get(row["event"], row["event"]),
                          audience=wa_notify.EVENTS[row["event"]][1] if row["event"] in wa_notify.EVENTS else "staff",
                          customer_name=info.get(row.get("request_code"), {}).get("customer_name", ""),
                          customer_phone=info.get(row.get("request_code"), {}).get("phone", ""),
                          technician_name=info.get(row.get("request_code"), {}).get("technician_name") or "")
            for row in rows]


def _clean_contact(payload: WaCcContactInput) -> dict:
    phone = wa_gateway.format_phone(payload.phone, "0")
    if phone is None:
        raise HTTPException(status_code=400, detail="Nomor WhatsApp belum benar, contoh 0812xxxxxxx")
    return {**payload.model_dump(), "name": payload.name.strip(), "note": payload.note.strip(), "phone": phone}


@router.get("/cc-contacts", response_model=list[WaCcContact])
async def list_cc_contacts() -> list[WaCcContact]:
    return [WaCcContact(**row) for row in await db.wa_cc_contacts.find({}, {"_id": 0}).sort("created_at", 1).to_list(500)]


@router.post("/cc-contacts", response_model=WaCcContact)
async def add_cc_contact(payload: WaCcContactInput) -> WaCcContact:
    import uuid

    data = _clean_contact(payload)
    if await db.wa_cc_contacts.find_one({"phone": data["phone"]}):
        raise HTTPException(status_code=409, detail="Nomor ini sudah ada di daftar tembusan")
    contact = WaCcContact(**data, id=str(uuid.uuid4()), created_at=datetime.now(timezone.utc))
    await db.wa_cc_contacts.insert_one(contact.model_dump())
    return contact


@router.put("/cc-contacts/{contact_id}", response_model=WaCcContact)
async def update_cc_contact(contact_id: str, payload: WaCcContactInput) -> WaCcContact:
    data = _clean_contact(payload)
    if await db.wa_cc_contacts.find_one({"phone": data["phone"], "id": {"$ne": contact_id}}):
        raise HTTPException(status_code=409, detail="Nomor ini sudah ada di daftar tembusan")
    row = await db.wa_cc_contacts.find_one_and_update({"id": contact_id}, {"$set": data}, projection={"_id": 0}, return_document=True)
    if row is None:
        raise HTTPException(status_code=404, detail="Nomor tembusan tidak ditemukan")
    return WaCcContact(**row)


@router.delete("/cc-contacts/{contact_id}", status_code=204)
async def delete_cc_contact(contact_id: str) -> None:
    if (await db.wa_cc_contacts.delete_one({"id": contact_id})).deleted_count == 0:
        raise HTTPException(status_code=404, detail="Nomor tembusan tidak ditemukan")


@router.get("/quick-messages", response_model=WaQuickMessageSet)
async def get_quick_messages() -> WaQuickMessageSet:
    return WaQuickMessageSet(items=await wa_notify.quick_messages())


@router.put("/quick-messages", response_model=WaQuickMessageSet)
async def update_quick_messages(payload: WaQuickMessageSet) -> WaQuickMessageSet:
    items = [item.model_dump() for item in payload.items]
    await db.settings.update_one({"key": "wa_quick_messages"}, {"$set": {"key": "wa_quick_messages", "items": items}}, upsert=True)
    return WaQuickMessageSet(items=items)


@router.delete("/quick-messages", response_model=WaQuickMessageSet)
async def reset_quick_messages() -> WaQuickMessageSet:
    await db.settings.delete_one({"key": "wa_quick_messages"})
    return WaQuickMessageSet(items=wa_notify.DEFAULT_QUICK_MESSAGES)
