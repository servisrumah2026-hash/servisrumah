import datetime

from .conftest import login_as

OPERATOR_EMAIL = "teknisi@servisrumah.id"
OPERATOR_PASSWORD = "Teknisi123!"
ANDI_EMAIL = "andi@servisrumah.id"
ANDI_PASSWORD = "Andi12345!"

WIB = datetime.timezone(datetime.timedelta(hours=7))


def _today_wib() -> str:
    return datetime.datetime.now(WIB).strftime("%Y-%m-%d")


def test_operator_sees_daily_recap_totals_and_per_technician(client):
    operator = login_as(client, OPERATOR_EMAIL, OPERATOR_PASSWORD)

    response = operator.get("/technician/daily-recap", params={"date": _today_wib()})
    assert response.status_code == 200
    body = response.json()
    for key in ("total", "completed", "pending", "technicians"):
        assert key in body
    assert isinstance(body["technicians"], list)
    if body["technicians"]:
        row = body["technicians"][0]
        for key in ("technician_id", "technician_name", "total", "completed", "pending", "presence_confirmed", "complaints"):
            assert key in row


def test_technician_forbidden_from_daily_recap(client):
    andi = login_as(client, ANDI_EMAIL, ANDI_PASSWORD)

    response = andi.get("/technician/daily-recap", params={"date": _today_wib()})
    assert response.status_code == 403
