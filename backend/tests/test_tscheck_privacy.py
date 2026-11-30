import uuid


def test_service_requests_without_ids_returns_empty_list(client):
    """GET /api/service-requests without an ids filter must never leak all customer data."""
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-privacy-{suffix}",
        "phone": "081200000000",
        "category_id": "kulkas",
        "issue": "Tidak dingin",
        "address": "Jl. tscheck privacy No. 1, Jakarta",
        "preferred_date": "2027-07-21",
        "time_slot": "pagi",
        "notes": "privacy fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    create_response = client.post("/service-requests", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()

    # No ids param -> must be empty, regardless of data present in DB.
    no_ids_response = client.get("/service-requests")
    assert no_ids_response.status_code == 200
    assert no_ids_response.json() == []

    # With the created id explicitly passed, it should be visible.
    with_id_response = client.get("/service-requests", params={"ids": created["id"]})
    assert with_id_response.status_code == 200
    matching = [item for item in with_id_response.json() if item["id"] == created["id"]]
    assert len(matching) == 1


def test_technician_endpoints_require_auth(client):
    """Technician routes must reject unauthenticated access."""
    summary_response = client.get("/technician/summary")
    assert summary_response.status_code == 401

    requests_response = client.get("/technician/requests")
    assert requests_response.status_code == 401

    technicians_response = client.get("/technician/technicians")
    assert technicians_response.status_code == 401
