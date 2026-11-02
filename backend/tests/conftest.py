"""Pre-scaffolded pytest fixtures for the FastAPI backend.

Tests hit the live uvicorn process managed by supervisor (not an in-process ASGI app), so
the app under test is the same one the frontend and Playwright see. Do NOT re-create this
file — add app-specific fixtures below the marker at the bottom.
"""

import os

import httpx
import pytest
import pytest_asyncio

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8001")
API_URL = f"{BACKEND_URL}/api"


def api_url(path: str = "") -> str:
    """Absolute URL for an /api route: api_url("/status") -> http://localhost:8001/api/status."""
    return f"{API_URL}{path}"


@pytest.fixture(scope="session")
def backend_url() -> str:
    return BACKEND_URL


@pytest.fixture
def client():
    """Sync httpx client rooted at /api — the default for endpoint tests.

    Example:
        def test_status(client):
            assert client.get("/status").status_code == 200
    """
    with httpx.Client(base_url=API_URL, timeout=30.0) as c:
        yield c


@pytest_asyncio.fixture
async def aclient():
    """Async variant, for tests that also await motor/backend helpers directly."""
    async with httpx.AsyncClient(base_url=API_URL, timeout=30.0) as c:
        yield c


# --- app-specific fixtures below this line ---


class AuthedClient:
    """Thin wrapper around httpx.Client that re-attaches the session cookie on every call.

    The backend issues the session cookie with the `Secure` attribute. Browsers treat
    `localhost` as a secure context so the cookie round-trips fine there, but httpx's
    cookie jar enforces the flag literally against the plain-http base_url and drops it.
    Passing the cookie explicitly on each request sidesteps that mismatch.
    """

    def __init__(self, client: httpx.Client, email: str, password: str):
        self._client = client
        login = client.post("/auth/login", json={"email": email, "password": password})
        login.raise_for_status()
        self._token = login.cookies.get("sr_session")

    def _cookies(self, extra: dict | None) -> dict:
        merged = {"sr_session": self._token}
        if extra:
            merged.update(extra)
        return merged

    def get(self, url: str, **kwargs):
        kwargs["cookies"] = self._cookies(kwargs.pop("cookies", None))
        return self._client.get(url, **kwargs)

    def post(self, url: str, **kwargs):
        kwargs["cookies"] = self._cookies(kwargs.pop("cookies", None))
        return self._client.post(url, **kwargs)

    def put(self, url: str, **kwargs):
        kwargs["cookies"] = self._cookies(kwargs.pop("cookies", None))
        return self._client.put(url, **kwargs)


def login_as(client: httpx.Client, email: str, password: str) -> AuthedClient:
    """Log in on the shared client and return a wrapper that keeps sending the session cookie."""
    return AuthedClient(client, email, password)
