"""Dashboard URL auto-correct: when the saved send_url is BiZETO's dashboard/conversations
page (not the send-message API endpoint) and the token still starts with "bzt_", the
effective config returned by GET /api/superadmin/whatsapp/gateway must be corrected to the
real send endpoint and header -- no real WhatsApp send is attempted by this test, it only
checks the effective config.
"""
import httpx
import pytest

from tests.conftest import api_url, login_as

SUPERADMIN_EMAIL = "parno86@gmail.com"
SUPERADMIN_PASSWORD = "Pemilik123!"

DASHBOARD_URL_CONFIG = {
    "enabled": True, "provider_name": "Bizeto", "send_url": "https://bizeto.samkarsa.com/conversations/whatsapp",
    "auth_header": "Authorization", "auth_scheme": "Bearer", "phone_field": "phone", "message_field": "message",
    "phone_format": "62", "body_format": "json", "extra_fields": "",
}


@pytest.fixture
def client() -> httpx.Client:
    with httpx.Client(base_url=api_url(), timeout=30.0) as c:
        yield c


@pytest.fixture
def superadmin(client: httpx.Client):
    return login_as(client, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD)


@pytest.fixture
def restore_gateway_config(superadmin):
    original = superadmin.get("/superadmin/whatsapp/gateway")
    original.raise_for_status()
    snapshot = original.json()
    yield snapshot
    restore_payload = {k: snapshot[k] for k in (
        "enabled", "provider_name", "send_url", "auth_header", "auth_scheme",
        "phone_field", "message_field", "phone_format", "body_format", "extra_fields",
    )}
    restored = superadmin.put("/superadmin/whatsapp/gateway", json=restore_payload)
    assert restored.status_code == 200, restored.text


def test_dashboard_url_is_auto_corrected_to_send_endpoint(superadmin, restore_gateway_config):
    saved = superadmin.put("/superadmin/whatsapp/gateway", json=DASHBOARD_URL_CONFIG)
    assert saved.status_code == 200, saved.text

    status = superadmin.get("/superadmin/whatsapp/gateway")
    assert status.status_code == 200, status.text
    body = status.json()
    assert body["send_url"] == "https://bizeto.samkarsa.com/api/v1/gateway/send/text", body
    assert body["auth_header"] == "X-API-Key", body
    assert body["enabled"] is True, body
    assert body["ready"] is True, body
