"""Bug fix: a new booking WITHOUT an email must still trigger the automatic WhatsApp
welcome/order_received message (previously send_in_background, which spawns the WA
send, was only called inside the `if request.email` branch in routers/services.py).

Uses the owner's real WhatsApp (08112291110) with whatsapp_opt_in=True so the gateway
actually attempts a real send and we can assert status == "sent" on wa_log, per the
preview BiZETO gateway note in the briefing. This is 1 of the max-3 real sends allowed
on this number across the whole test run.
"""
import time

import httpx
import pytest

from tests.conftest import api_url

RESERVED_OPT_IN_PHONE = "08112291110"

# SKIPPED BY DEFAULT: this test places a real booking on the owner's own WhatsApp number
# and the preview BiZETO gateway really sends the message. The briefing capped real sends
# on this number at 3 total for the whole test session; that cap was already reached (plus
# this test + test_tscheck_wa_with_email_booking.py + the booking-no-email-triggers-whatsapp
# browser check already proved the fix on 2026-11-30, see /app/test_reports/iteration_7.json).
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


def test_booking_without_email_still_sends_whatsapp(client: httpx.Client):
    payload = {
        "customer_name": "TEST_tscheck WA No Email",
        "phone": RESERVED_OPT_IN_PHONE,
        "email": "",
        "category_id": "ac",
        "issue": "Tidak dingin (tscheck wa no email)",
        "address": "Jl. Tscheck WA No Email No. 1, Jakarta",
        "preferred_date": "2026-03-01",
        "time_slot": "pagi",
        "customer_location": {"lat": -6.2, "lng": 106.8, "accuracy": 10, "source": "pin"},
        "whatsapp_opt_in": True,
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200, created.text
    body = created.json()
    assert body["email"] == ""
    request_id = body["id"]

    wa_log = _poll_wa_log(client, request_id)
    assert wa_log, f"expected a wa_log entry to appear for {request_id}, got none"
    relevant = [entry for entry in wa_log if entry["kind"] in ("welcome", "order_received")]
    assert relevant, f"expected a welcome/order_received wa_log entry, got {wa_log}"
    assert relevant[-1]["status"] == "sent", f"expected status 'sent', got {relevant[-1]}"
    # Exactly one welcome/order_received entry logged for this no-email booking (no duplicate send).
    assert len(relevant) == 1, f"expected exactly one welcome/order_received entry, got {relevant}"
