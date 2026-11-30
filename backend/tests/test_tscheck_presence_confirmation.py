import datetime
import uuid

import pytest

WIB = datetime.timezone(datetime.timedelta(hours=7))


def _today_wib() -> str:
    return datetime.datetime.now(WIB).strftime("%Y-%m-%d")


@pytest.fixture
def today_request(client):
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-presence-{suffix}",
        "phone": "081200000001",
        "category_id": "ac",
        "issue": "AC tidak dingin",
        "address": "Jl. tscheck presence No. 1, Jakarta",
        "preferred_date": _today_wib(),
        "time_slot": "pagi",
        "notes": "presence fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200
    return created.json()


def test_confirm_presence_is_idempotent_and_notifies(client, today_request):
    request_id = today_request["id"]
    assert today_request.get("presence_confirmed_at") is None

    first = client.post(f"/service-requests/{request_id}/confirm-presence")
    assert first.status_code == 200
    body = first.json()
    assert body["presence_confirmed_at"] is not None

    # Idempotent: calling again keeps the same confirmation, no error.
    second = client.post(f"/service-requests/{request_id}/confirm-presence")
    assert second.status_code == 200
    assert second.json()["presence_confirmed_at"] is not None

    notifications = client.get("/notifications", params={"request_ids": request_id})
    assert notifications.status_code == 200
    titles = [n["title"] for n in notifications.json()]
    assert "Kehadiran dikonfirmasi" in titles


def test_confirm_presence_rejected_on_unknown_request(client):
    response = client.post("/service-requests/does-not-exist/confirm-presence")
    assert response.status_code == 404
