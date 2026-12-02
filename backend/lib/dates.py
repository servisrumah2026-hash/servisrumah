"""Server-side date helpers. The pod clock is UTC — anchor "today" here, never in the browser."""

import os
from datetime import datetime
from zoneinfo import ZoneInfo


def today_iso(tz: str | None = None) -> str:
    """Today's date as YYYY-MM-DD in `tz` (default: APP_TZ env, else UTC)."""
    zone = tz or os.environ.get("APP_TZ", "UTC")
    return datetime.now(ZoneInfo(zone)).strftime("%Y-%m-%d")


APP_ZONE = "Asia/Jakarta"  # business runs in WIB; queue "today/this week" follow the shop's clock


def received_window(period: str, date_from: str | None = None, date_to: str | None = None) -> tuple[datetime, datetime] | None:
    """UTC [start, end) for a queue time filter, computed on WIB calendar days. None = invalid range."""
    from datetime import date, time, timedelta, timezone

    zone = ZoneInfo(APP_ZONE)
    today = datetime.now(zone).date()
    if period == "today":
        start, end = today, today
    elif period == "yesterday":
        start = end = today - timedelta(days=1)
    elif period == "week":  # Monday-based week
        start, end = today - timedelta(days=today.weekday()), today
    elif period == "month":
        start, end = today.replace(day=1), today
    else:
        try:
            start = date.fromisoformat(date_from or "")
            end = date.fromisoformat(date_to or date_from or "")
        except ValueError:
            return None
        if end < start:
            return None
    to_utc = lambda day: datetime.combine(day, time.min, zone).astimezone(timezone.utc).replace(tzinfo=None)  # noqa: E731
    return to_utc(start), to_utc(end + timedelta(days=1))
