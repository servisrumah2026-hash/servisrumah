"""Super admin WA gateway: wrong dashboard URL on test-send must surface a readable 405 message,
not the provider's raw HTML error page. See bug report: Operator > WhatsApp otomatis > Koneksi penyedia.

SUPERSEDED / NOW SKIPPED (this iteration's fix, 30 Nov 2026): lib/wa_gateway.get_config() now
auto-corrects exactly this BiZETO dashboard-URL-instead-of-API-endpoint mistake whenever the token
starts with "bzt_" (see test_tscheck_wa_gateway_url_autocorrect.py, which is the intended replacement
assertion). That means this test's PUT no longer produces a broken config by the time /test runs --
get_config() silently repairs the send_url/auth_header to the real BiZETO endpoint first. Worse, the
superadmin/whatsapp/test endpoint forces `enabled=True` on the (now-corrected) config before sending,
so re-running this test actually places a REAL WhatsApp send to 628112291110. That happened twice while
verifying this iteration's fix (confirmed via db.wa_outbox: two "sent" rows at 11:54:18 and 11:54:31 UTC
on 2026-11-30) -- an unintended real send to a number outside this session's briefing allow-list
(only 08128052324 was authorized, capped at 2). Skipping to stop any further accidental sends; the
criterion this test exercised is now covered without any real network call by
test_tscheck_wa_gateway_url_autocorrect.py.
"""
import httpx
import pytest

from tests.conftest import login_as

pytestmark = pytest.mark.skip(
    reason="Superseded by the BiZETO URL auto-correct fix (this iteration) -- re-running sends a REAL "
           "WhatsApp message to 628112291110 (confirmed twice via db.wa_outbox while investigating this "
           "iteration's fix). See test_tscheck_wa_gateway_url_autocorrect.py for the replacement assertion."
)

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
