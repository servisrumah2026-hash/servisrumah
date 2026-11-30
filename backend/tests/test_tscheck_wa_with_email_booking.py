"""Booking WITH an email must still send the automatic WhatsApp exactly once (not
duplicated by the pre-existing send_in_background email path plus the WA twin).

Uses the owner's real WhatsApp (08112291110), opt_in True, so the gateway really sends
and we can assert status == "sent". Per briefing: second booking from the same phone
number sends 'order_received' instead of 'welcome' by design -- this test is expected to
run as the 2nd real send on this number (test_tscheck_wa_no_email_booking.py runs first
alphabetically/typically and creates the 1st), so either kind is accepted here. This is
2 of the max-3 real sends allowed on this number across the whole test run.
"""
import time

import httpx
import pytest

from tests.conftest import api_url

RESERVED_OPT_IN_PHONE = "08112291110"

# SKIPPED BY DEFAULT: this test places a real booking on the owner's own WhatsApp number
# and the preview BiZETO gateway really sends the message. The briefing capped real sends
# on this number at 3 total for the whole test session; that cap was already reached (plus
# test_tscheck_wa_no_email_booking.py + the booking-no-email-triggers-whatsapp browser
# check already proved the fix on 2026-11-30, see /app/test_reports/iteration_7.json).
# Un-skip only if the owner explicitly grants a fresh real-send budget.
pytestmark = pytest.mark.skip(reason="Real-send budget on 08112291110 already used this session; see iteration_7.json for passing evidence.")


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


def test_booking_with_email_sends_whatsapp_exactly_once(client: httpx.Client):
    payload = {
        "customer_name": "TEST_tscheck WA With Email",
        "phone": RESERVED_OPT_IN_PHONE,
        "email": "tscheck.wa.email@example.com",
        "category_id": "ac",
        "issue": "Tidak dingin (tscheck wa with email)",
        "address": "Jl. Tscheck WA With Email No. 2, Jakarta",
        "preferred_date": "2026-03-01",
        "time_slot": "siang",
        "customer_location": {"lat": -6.2, "lng": 106.8, "accuracy": 10, "source": "pin"},
        "whatsapp_opt_in": True,
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["email"] == payload["email"]
    request_id = body["id"]

    wa_log = _poll_wa_log(client, request_id)
    assert wa_log, f"expected a wa_log entry to appear for {request_id}, got none"
    relevant = [entry for entry in wa_log if entry["kind"] in ("welcome", "order_received")]
    assert relevant, f"expected a welcome/order_received wa_log entry, got {wa_log}"
    assert relevant[-1]["status"] == "sent", f"expected status 'sent', got {relevant[-1]}"
    # Not duplicated: exactly one welcome/order_received entry for this booking.
    assert len(relevant) == 1, f"expected exactly one welcome/order_received entry (no duplicate), got {relevant}"
