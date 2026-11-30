"""Super admin WA gateway: wrong dashboard URL on test-send must surface a readable 405 message,
not the provider's raw HTML error page. See bug report: Operator > WhatsApp otomatis > Koneksi penyedia.
"""
import httpx
import pytest

from tests.conftest import login_as

SUPERADMIN_EMAIL = "parno86@gmail.com"
SUPERADMIN_PASSWORD = "Pemilik123!"


@pytest.fixture
def superadmin(client: httpx.Client):
    return login_as(client, SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD)


@pytest.fixture
def restore_gateway_config(superadmin: "login_as"):
    """Snapshot the current config and restore it after the test mutates it."""
    original = superadmin.get("/superadmin/whatsapp/gateway")
    original.raise_for_status()
    snapshot = original.json()
    yield snapshot
    restore_payload = {k: snapshot[k] for k in (
        "enabled", "provider_name", "send_url", "auth_header", "auth_scheme",
        "phone_field", "message_field", "phone_format", "body_format", "extra_fields",
    )}
    restored = superadmin.put("/superadmin/whatsapp/gateway", json=restore_payload)
    assert restored.status_code == 200


def test_wrong_dashboard_url_gives_readable_405_message(superadmin, restore_gateway_config):
    # Save the WRONG dashboard URL that reproduces the bug report (BiZETO's conversations
    # page, not the send-message API endpoint).
    wrong_config = {
        "enabled": False,
        "provider_name": "Bizeto",
        "send_url": "https://bizeto.samkarsa.com/conversations/whatsapp",
        "auth_header": "Authorization",
        "auth_scheme": "Bearer",
        "phone_field": "phone",
        "message_field": "message",
        "phone_format": "62",
        "body_format": "json",
        "extra_fields": "",
    }
    saved = superadmin.put("/superadmin/whatsapp/gateway", json=wrong_config)
    assert saved.status_code == 200, saved.text

    result = superadmin.post(
        "/superadmin/whatsapp/test",
        json={"phone": "628112291110", "text": "tscheck wa gateway 405"},
    )
    assert result.status_code == 200, result.text
    body = result.json()

    assert body["ok"] is False
    assert "Alamat API salah (HTTP 405)" in body["detail"], body["detail"]
    lowered = body["detail"].lower()
    assert "<html" not in lowered
    assert "nginx" not in lowered
