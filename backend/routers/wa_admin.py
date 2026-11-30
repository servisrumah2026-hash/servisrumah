"""Super admin: WhatsApp gateway settings, editable automatic messages, test send and outbox."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from lib import wa_gateway, wa_notify
from lib.auth import require_superadmin
from lib.db import db
from lib.whatsapp import whatsapp_configured
from models.wa import WaQuickMessageSet, WaGatewayConfig, WaGatewayStatus, WaOutboxEntry, WaTemplate, WaTemplateUpdate, WaTest, WaTestResult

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
    await db.wa_outbox.insert_one({"event": "test", "to": wa_gateway.mask(payload.phone), "status": "sent" if ok else "failed",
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
async def outbox() -> list[WaOutboxEntry]:
    labels = {event: spec[0] for event, spec in wa_notify.EVENTS.items()} | {"test": "Pesan uji", "manual": "Pesan manual"}
    rows = await db.wa_outbox.find({}, {"_id": 0}).sort("at", -1).to_list(30)
    return [WaOutboxEntry(**row, label=labels.get(row["event"], row["event"])) for row in rows]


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
