import uuid


def _payload(suffix: str) -> dict:
    return {
        "customer_name": f"tscheck-loc-{suffix}",
        "phone": "081200000100",
        "category_id": "ac",
        "issue": "Tidak dingin",
        "address": "Jl. tscheck location No. 1, Jakarta",
        "preferred_date": "2027-08-01",
        "time_slot": "pagi",
        "notes": "location requirement fixture",
    }


def test_service_request_without_location_is_rejected(client):
    suffix = uuid.uuid4().hex[:8]
    response = client.post("/service-requests", json=_payload(suffix))
    assert response.status_code == 422
    assert "Titik lokasi wajib diisi" in response.json()["detail"]


def test_service_request_with_location_is_accepted(client):
    suffix = uuid.uuid4().hex[:8]
    payload = _payload(suffix)
    payload["customer_location"] = {"lat": -6.1877, "lng": 106.8236, "accuracy": 15, "source": "pin"}
    response = client.post("/service-requests", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["customer_name"] == payload["customer_name"]
