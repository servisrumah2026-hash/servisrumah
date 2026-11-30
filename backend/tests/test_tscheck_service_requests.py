import uuid


def test_created_request_is_returned_by_tracking_list(client):
    suffix = uuid.uuid4().hex[:8]
    payload = {
        "customer_name": f"tscheck-tracking-{suffix}",
        "phone": "081298765432",
        "category_id": "kulkas",
        "issue": "Kurang dingin",
        "address": "Jl. tscheck tracking No. 20, Jakarta",
        "preferred_date": "2027-07-20",
        "time_slot": "siang",
        "notes": "tracking fixture",
        "customer_location": {"lat": -6.2, "lng": 106.816, "accuracy": 10, "source": "gps"},
    }
    create_response = client.post("/service-requests", json=payload)
    assert create_response.status_code == 200
    created = create_response.json()

    list_response = client.get("/service-requests", params={"ids": created["id"]})
    assert list_response.status_code == 200
    matching = [item for item in list_response.json() if item["id"] == created["id"]]
    assert len(matching) == 1
    assert matching[0]["request_code"] == created["request_code"]
    assert matching[0]["category_name"] == "Kulkas"
    assert matching[0]["status"] in ("pending", "awaiting_payment")
