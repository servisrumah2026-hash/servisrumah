import datetime
import uuid

from .conftest import login_as

OPERATOR_EMAIL = "teknisi@servisrumah.id"
OPERATOR_PASSWORD = "Teknisi123!"
ANDI_EMAIL = "andi@servisrumah.id"
ANDI_PASSWORD = "Andi12345!"

WIB = datetime.timezone(datetime.timedelta(hours=7))


def _today_wib() -> str:
    return datetime.datetime.now(WIB).strftime("%Y-%m-%d")


def _create_assigned_and_on_the_way(client) -> str:
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-eta-{suffix}",
        "phone": "081200000003",
        "category_id": "ac",
        "issue": "AC bocor",
        "address": "Jl. tscheck eta No. 3, Jakarta",
        "preferred_date": _today_wib(),
        "time_slot": "sore",
        "notes": "eta fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200
    request_id = created.json()["id"]

    operator = login_as(client, OPERATOR_EMAIL, OPERATOR_PASSWORD)
    assert operator.post(f"/technician/requests/{request_id}/accept").status_code == 200
    assert operator.post(f"/technician/requests/{request_id}/assign", json={"technician_id": "tech-andi"}).status_code == 200

    andi = login_as(client, ANDI_EMAIL, ANDI_PASSWORD)
    assert andi.post(f"/technician/requests/{request_id}/status", json={"status": "on_the_way"}).status_code == 200
    return request_id


def test_sharing_location_while_on_the_way_is_accepted(client):
    request_id = _create_assigned_and_on_the_way(client)
    andi = login_as(client, ANDI_EMAIL, ANDI_PASSWORD)

    response = andi.post(
        f"/technician/requests/{request_id}/location",
        json={"lat": -6.2, "lng": 106.816, "accuracy": 12.5},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "on_the_way"
    # live_eta is attached (eta_seconds/arrival_at may be null per spec_deviations: Routes API disabled).
    assert body["live_eta"] is not None
    assert body["live_eta"]["lat"] == -6.2

    # Moving past on_the_way clears live_eta (spec #22).
    moved = andi.post(f"/technician/requests/{request_id}/status", json={"status": "in_progress"})
    assert moved.status_code == 200
    assert moved.json()["live_eta"] is None


def test_location_rejected_when_not_on_the_way(client):
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-eta-reject-{suffix}",
        "phone": "081200000004",
        "category_id": "ac",
        "issue": "AC bocor",
        "address": "Jl. tscheck eta No. 4, Jakarta",
        "preferred_date": _today_wib(),
        "time_slot": "sore",
        "notes": "eta reject fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200
    request_id = created.json()["id"]

    operator = login_as(client, OPERATOR_EMAIL, OPERATOR_PASSWORD)
    assert operator.post(f"/technician/requests/{request_id}/accept").status_code == 200
    assert operator.post(f"/technician/requests/{request_id}/assign", json={"technician_id": "tech-andi"}).status_code == 200

    andi = login_as(client, ANDI_EMAIL, ANDI_PASSWORD)
    response = andi.post(
        f"/technician/requests/{request_id}/location",
        json={"lat": -6.2, "lng": 106.816},
    )
    assert response.status_code == 400
