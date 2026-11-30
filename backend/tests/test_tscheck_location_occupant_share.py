import uuid


def test_occupant_location_request_lifecycle(client):
    suffix = uuid.uuid4().hex[:8]
    created = client.post("/location-requests", json={"address": f"tscheck-occupant-{suffix}"})
    assert created.status_code == 200
    token = created.json()["token"]

    waiting = client.get(f"/location-requests/{token}")
    assert waiting.status_code == 200
    assert waiting.json()["status"] == "waiting"

    shared = client.put(f"/location-requests/{token}", json={"lat": -6.1877, "lng": 106.8236, "accuracy": 20, "source": "gps"})
    assert shared.status_code == 200
    body = shared.json()
    assert body["status"] == "shared"
    assert body["location"]["source"] == "occupant"
    assert abs(body["location"]["lat"] - (-6.1877)) < 0.0001

    fetched = client.get(f"/location-requests/{token}")
    assert fetched.status_code == 200
    assert fetched.json()["status"] == "shared"


def test_bogus_location_request_token_returns_404(client):
    response = client.get("/location-requests/bogus-token-does-not-exist")
    assert response.status_code == 404
    assert "tidak ditemukan" in response.json()["detail"]
