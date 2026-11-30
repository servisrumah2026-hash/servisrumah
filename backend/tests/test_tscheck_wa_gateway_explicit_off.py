"""Explicit "off" must be respected even when the token is a bzt_ token and the saved
send_url is the correct BiZETO endpoint: enabled=false must stay false (no auto-fallback
flips it on), and a booking placed while it is off logs WhatsApp as not sent, with no real
network call made (lib.wa_gateway.send short-circuits on is_ready() before touching the
network, so this is safe to run with whatsapp_opt_in=True on a non-owner test number).
"""
import time

import httpx
import pytest

from tests.conftest import api_url, login_as

SUPERADMIN_EMAIL = "parno86@gmail.com"
SUPERADMIN_PASSWORD = "Pemilik123!"
SAFE_TEST_PHONE = "081200000013"  # not the owner's real number; no network call is ever made while disabled

CORRECT_URL_DISABLED_CONFIG = {
    "enabled": False, "provider_name": "BiZETO", "send_url": "https://bizeto.samkarsa.com/api/v1/gateway/send/text",
    "auth_header": "X-API-Key", "auth_scheme": "", "phone_field": "phone", "message_field": "message",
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


def _wa_log_after_wait(client: httpx.Client, request_id: str, wait: float = 6.0) -> list[dict]:
    """lib.wa_notify.spawn_customer gates the whole notify on gateway_ready() before it even calls
    notify_customer, so while the gateway is explicitly off there is no wa_log entry at all (not even a
    'skipped' one) -- that absence, after giving the fire-and-forget background task time to run, IS the
    proof that no send was attempted."""
    time.sleep(wait)
    resp = client.get(f"/service-requests/{request_id}")
    resp.raise_for_status()
    return resp.json().get("wa_log", [])


def test_explicit_off_is_respected_and_booking_does_not_send(client: httpx.Client, superadmin, restore_gateway_config):
    saved = superadmin.put("/superadmin/whatsapp/gateway", json=CORRECT_URL_DISABLED_CONFIG)
    assert saved.status_code == 200, saved.text

    status = superadmin.get("/superadmin/whatsapp/gateway")
    assert status.status_code == 200, status.text
    body = status.json()
    assert body["enabled"] is False, body
    assert body["ready"] is False, body

    payload = {
        "customer_name": "TEST_tscheck WA Explicit Off",
        "phone": SAFE_TEST_PHONE,
        "email": "",
        "category_id": "ac",
        "issue": "Tidak dingin (tscheck wa explicit off)",
        "address": "Jl. Tscheck WA Explicit Off No. 1, Jakarta",
        "preferred_date": "2026-03-01",
        "time_slot": "pagi",
        "customer_location": {"lat": -6.2, "lng": 106.8, "accuracy": 10, "source": "pin"},
        "whatsapp_opt_in": True,
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200, created.text
    request_id = created.json()["id"]

    wa_log = _wa_log_after_wait(client, request_id)
    sent_entries = [entry for entry in wa_log if entry["kind"] in ("welcome", "order_received") and entry["status"] == "sent"]
    assert not sent_entries, f"expected NO real WhatsApp send while gateway is explicitly off, got {sent_entries}"
