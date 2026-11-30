def test_google_maps_short_link_resolves_to_coordinates(client):
    response = client.post("/location/resolve-link", json={"url": "https://maps.app.goo.gl/AhrqeSyc7pND2GLj8"})
    assert response.status_code == 200
    body = response.json()
    assert abs(body["lat"] - (-6.1877)) < 0.01
    assert abs(body["lng"] - 106.8236) < 0.01
    assert body["source"] == "link"


def test_non_google_link_is_rejected(client):
    response = client.post("/location/resolve-link", json={"url": "https://example.com/not-maps"})
    assert response.status_code == 400
    assert "Google Maps" in response.json()["detail"]


def test_address_search_returns_results(client):
    response = client.get("/location/search", params={"q": "Jalan Sudirman Jakarta"})
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) > 0
    assert "lat" in rows[0] and "lng" in rows[0]
