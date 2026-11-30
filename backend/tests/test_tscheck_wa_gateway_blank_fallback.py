"""Bug fix: production's db.settings.wa_gateway had no usable send URL / was disabled
(blank-config environment never completed the dashboard form). lib/wa_gateway.get_config
now falls back to the verified BiZETO defaults whenever WA_GATEWAY_TOKEN starts with
"bzt_" and the saved send_url is blank, so bookings on that environment still send.

Verifies:
1. GET /api/superadmin/whatsapp/gateway reflects the BiZETO fallback (enabled, correct
   send_url/auth_header, ready=true) when the saved config is the blank shape described
   in the bug report.
2. A real booking placed while that fallback is in effect actually logs wa_log status
   "sent" (real BiZETO send to the owner's own number, within the briefing's cap of 2
   real sends on 08128052324 for this session -- this is send #1 of 2).
"""
import time

import httpx
import pytest

from tests.conftest import api_url, login_as

SUPERADMIN_EMAIL = "parno86@gmail.com"
SUPERADMIN_PASSWORD = "Pemilik123!"
OWNER_OPT_IN_PHONE = "08128052324"

BLANK_CONFIG = {
    "enabled": False, "provider_name": "Bizeto", "send_url": "", "auth_header": "Authorization",
    "auth_scheme": "Bearer", "phone_field": "phone", "message_field": "message",
    "phone_format": "62", "body_format": "json", "extra_fields": "",
}


@pytest.fixture
def client() -> httpx.Client:
    with httpx.Client(base_url=api_url(), timeout=30.0) as c:
        yield c


@pytest.fixture
def superadmin(client: httpx.Client):
    return login_as(client, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD)


@pytest.fixture
def restore_gateway_config(superadmin):
    """Snapshot the current (good) config and restore it after the test mutates it."""
    original = superadmin.get("/superadmin/whatsapp/gateway")
    original.raise_for_status()
    snapshot = original.json()
    yield snapshot
    restore_payload = {k: snapshot[k] for k in (
        "enabled", "provider_name", "send_url", "auth_header", "auth_scheme",
        "phone_field", "message_field", "phone_format", "body_format", "extra_fields",
    )}
    restored = superadmin.put("/superadmin/whatsapp/gateway", json=restore_payload)
    assert restored.status_code == 200, restored.text


def _poll_wa_log(client: httpx.Client, request_id: str, timeout: float = 15.0) -> list[dict]:
    deadline = time.monotonic() + timeout
    last: list[dict] = []
    while time.monotonic() < deadline:
        resp = client.get(f"/service-requests/{request_id}")
        resp.raise_for_status()
        last = resp.json().get("wa_log", [])
        if last:
            return last
        time.sleep(1)
    return last


@pytest.mark.skip(reason="Real-send: places a real booking to the owner's WhatsApp (08128052324). Already run "
                          "once successfully this session (send #1 of the briefing's 2-send cap) -- see evidence "
                          "in this iteration's test report (iteration_8.json). Un-skip only with an explicitly "
                          "renewed real-send budget; a second un-skipped run would consume send #2 of 2.")
def test_blank_config_falls_back_to_bizeto_and_booking_sends(client: httpx.Client, superadmin, restore_gateway_config):
    saved = superadmin.put("/superadmin/whatsapp/gateway", json=BLANK_CONFIG)
    assert saved.status_code == 200, saved.text

    status = superadmin.get("/superadmin/whatsapp/gateway")
    assert status.status_code == 200, status.text
    body = status.json()
    assert body["enabled"] is True, body
    assert body["send_url"] == "https://bizeto.samkarsa.com/api/v1/gateway/send/text", body
    assert body["auth_header"] == "X-API-Key", body
    assert body["ready"] is True, body

    payload = {
        "customer_name": "TEST_tscheck WA Blank Fallback",
        "phone": OWNER_OPT_IN_PHONE,
        "email": "",
        "category_id": "ac",
        "issue": "Tidak dingin (tscheck wa blank fallback)",
        "address": "Jl. Tscheck WA Blank Fallback No. 1, Jakarta",
        "preferred_date": "2026-03-01",
        "time_slot": "pagi",
        "customer_location": {"lat": -6.2, "lng": 106.8, "accuracy": 10, "source": "pin"},
        "whatsapp_opt_in": True,
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200, created.text
    request_id = created.json()["id"]

    wa_log = _poll_wa_log(client, request_id)
    relevant = [entry for entry in wa_log if entry["kind"] in ("welcome", "order_received")]
    assert relevant, f"expected a welcome/order_received wa_log entry, got {wa_log}"
    assert relevant[-1]["status"] == "sent", f"expected status 'sent', got {relevant[-1]}"
