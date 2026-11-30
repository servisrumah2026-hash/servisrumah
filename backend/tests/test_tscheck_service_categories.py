import uuid


def test_service_categories_include_all_home_categories(client):
    response = client.get("/services/categories")
    assert response.status_code == 200
    categories = response.json()
    assert [item["name"] for item in categories] == ["AC", "Kulkas", "Mesin Cuci", "Kompor", "Lainnya"]


def test_service_request_create_returns_pending_request(client):
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-{suffix}",
        "phone": "081234567890",
        "category_id": "ac",
        "issue": "Tidak dingin",
        "address": "Jl. tscheck service categories No. 10",
        "preferred_date": "2027-06-15",
        "time_slot": "pagi",
        "notes": "tscheck fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    response = client.post("/service-requests", json=payload)
    assert response.status_code == 200
    created = response.json()
    assert created["customer_name"] == payload["customer_name"]
    assert created["status"] in ("pending", "awaiting_payment")
    assert created["request_code"].startswith("SRV-")
