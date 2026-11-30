"""Opt-out respected: whatsapp_opt_in=False must log a skipped wa_log entry and never
reach the gateway, regardless of whether an email was supplied.

Uses a safe non-owner test phone number (whatsapp_opt_in=False, per briefing) so no real
message is attempted.
"""
import time

import httpx
import pytest

from tests.conftest import api_url

SAFE_OPT_OUT_PHONE = "081200000012"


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


@pytest.fixture
def client() -> httpx.Client:
    with httpx.Client(base_url=api_url(), timeout=30.0) as c:
        yield c


def test_opt_out_booking_skips_whatsapp(client: httpx.Client):
    payload = {
        "customer_name": "TEST_tscheck WA Opt Out",
        "phone": SAFE_OPT_OUT_PHONE,
        "email": "",
        "category_id": "ac",
        "issue": "Tidak dingin (tscheck wa opt out)",
        "address": "Jl. Tscheck WA Opt Out No. 3, Jakarta",
        "preferred_date": "2026-03-01",
        "time_slot": "sore",
        "customer_location": {"lat": -6.2, "lng": 106.8, "accuracy": 10, "source": "pin"},
        "whatsapp_opt_in": False,
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["whatsapp_opt_in"] is False
    request_id = body["id"]

    wa_log = _poll_wa_log(client, request_id)
    assert wa_log, f"expected a wa_log entry to appear for {request_id}, got none"
    relevant = [entry for entry in wa_log if entry["kind"] in ("welcome", "order_received")]
    assert relevant, f"expected a welcome/order_received wa_log entry, got {wa_log}"
    entry = relevant[-1]
    assert entry["status"] in (None, "skipped"), f"expected status None/'skipped', got {entry}"
    assert entry["detail"] == "Pelanggan tidak memilih kabar WhatsApp", entry
