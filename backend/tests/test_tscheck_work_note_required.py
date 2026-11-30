import datetime
import uuid

import pytest

from .conftest import login_as

WIB = datetime.timezone(datetime.timedelta(hours=7))

ANDI_EMAIL = "andi@servisrumah.id"
ANDI_PASSWORD = "Andi12345!"
OPERATOR_EMAIL = "teknisi@servisrumah.id"
OPERATOR_PASSWORD = "Teknisi123!"


def _today_wib() -> str:
    return datetime.datetime.now(WIB).strftime("%Y-%m-%d")


def _create_and_assign_to_andi(client) -> str:
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-worknote-{suffix}",
        "phone": "081200000002",
        "category_id": "kulkas",
        "issue": "Bunga es",
        "address": "Jl. tscheck worknote No. 2, Jakarta",
        "preferred_date": _today_wib(),
        "time_slot": "siang",
        "notes": "worknote fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    created = client.post("/service-requests", json=payload)
    assert created.status_code == 200
    request_id = created.json()["id"]

    operator = login_as(client, OPERATOR_EMAIL, OPERATOR_PASSWORD)
    accepted = operator.post(f"/technician/requests/{request_id}/accept")
    assert accepted.status_code == 200
    assigned = operator.post(f"/technician/requests/{request_id}/assign", json={"technician_id": "tech-andi"})
    assert assigned.status_code == 200
    return request_id


def test_technician_completion_requires_work_note(client):
    request_id = _create_and_assign_to_andi(client)

    andi = login_as(client, ANDI_EMAIL, ANDI_PASSWORD)

    # Move into progress first (field technician allowed transition).
    on_the_way = andi.post(f"/technician/requests/{request_id}/status", json={"status": "on_the_way"})
    assert on_the_way.status_code == 200
    in_progress = andi.post(f"/technician/requests/{request_id}/status", json={"status": "in_progress"})
    assert in_progress.status_code == 200

    # Completing without a work note is rejected for a technician.
    rejected = andi.post(f"/technician/requests/{request_id}/status", json={"status": "completed"})
    assert rejected.status_code == 400
    assert "catatan" in rejected.json()["detail"].lower()

    # Completing with a real note (>=3 chars) succeeds.
    completed = andi.post(
        f"/technician/requests/{request_id}/status",
        json={"status": "completed", "work_note": "Sudah dibersihkan dan dingin kembali"},
    )
    assert completed.status_code == 200
    body = completed.json()
    assert body["status"] == "completed"
    assert body["work_note"] == "Sudah dibersihkan dan dingin kembali"


def test_operator_can_complete_without_work_note(client):
    request_id = _create_and_assign_to_andi(client)

    operator = login_as(client, OPERATOR_EMAIL, OPERATOR_PASSWORD)
    operator.post(f"/technician/requests/{request_id}/status", json={"status": "on_the_way"})
    operator.post(f"/technician/requests/{request_id}/status", json={"status": "in_progress"})

    completed = operator.post(f"/technician/requests/{request_id}/status", json={"status": "completed"})
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
