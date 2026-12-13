from fastapi.testclient import TestClient
import httpx

from app.main import create_app
from app.security import create_access_token
from app.settings import Settings

TEST_SETTINGS = Settings(jwt_secret="test-secret-with-more-than-thirty-two-characters")


def _client():
    app = create_app(settings=TEST_SETTINGS)
    token = create_access_token("507f1f77bcf86cd799439011", "Consultor", TEST_SETTINGS)
    return TestClient(app), {"Authorization": f"Bearer {token}"}


def test_exchange_defaults_to_one_mxn_without_required_query_parameters(monkeypatch):
    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url, *, params=None):
            assert params == {"from": "MXN", "to": "EUR,USD", "amount": 1}
            return httpx.Response(
                200,
                json={"date": "2026-12-12", "rates": {"EUR": 0.05, "USD": 0.06}},
                request=httpx.Request("GET", url),
            )

    monkeypatch.setattr("app.routes.external.httpx.AsyncClient", FakeAsyncClient)
    client, auth = _client()
    response = client.get("/api/external/exchange", headers=auth)

    assert response.status_code == 200
    assert response.json() == {
        "base": "MXN",
        "amount": 1,
        "date": "2026-12-12",
        "provider": "Frankfurter",
        "rates": {"MXN": 1, "EUR": 0.05, "USD": 0.06},
    }


def test_exchange_retries_frankfurter_before_success(monkeypatch):
    attempts = []

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url, *, params=None):
            attempts.append(url)
            if len(attempts) == 1:
                raise httpx.TimeoutException("temporary timeout")
            return httpx.Response(
                200,
                json={"date": "2026-12-12", "rates": {"EUR": 0.05, "USD": 0.06}},
                request=httpx.Request("GET", url),
            )

    async def no_wait(_):
        return None

    monkeypatch.setattr("app.routes.external.httpx.AsyncClient", FakeAsyncClient)
    monkeypatch.setattr("app.routes.external.asyncio.sleep", no_wait)
    client, auth = _client()
    response = client.get("/api/external/exchange?amount=10&base=MXN", headers=auth)

    assert response.status_code == 200
    assert response.json()["provider"] == "Frankfurter"
    assert response.json()["rates"] == {"MXN": 10, "EUR": 0.5, "USD": 0.6}
    assert len(attempts) == 2
    assert all("open.er-api.com" not in url for url in attempts)


def test_exchange_falls_back_to_open_er_api(monkeypatch):
    attempts = []

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def get(self, url, *, params=None):
            attempts.append(url)
            if "frankfurter" in url:
                return httpx.Response(
                    503,
                    json={"error": "temporarily unavailable"},
                    request=httpx.Request("GET", url),
                )
            return httpx.Response(
                200,
                json={
                    "result": "success",
                    "time_last_update_utc": "Fri, 12 Dec 2026 00:00:01 +0000",
                    "conversion_rates": {"EUR": 0.05, "USD": 0.06},
                },
                request=httpx.Request("GET", url),
            )

    async def no_wait(_):
        return None

    monkeypatch.setattr("app.routes.external.httpx.AsyncClient", FakeAsyncClient)
    monkeypatch.setattr("app.routes.external.asyncio.sleep", no_wait)
    client, auth = _client()
    response = client.get("/api/external/exchange?amount=20&base=MXN", headers=auth)

    assert response.status_code == 200
    assert response.json()["provider"] == "open.er-api.com"
    assert response.json()["rates"] == {"MXN": 20, "EUR": 1, "USD": 1.2}
    assert len(attempts) == 3
    assert attempts[-1].endswith("/v6/latest/MXN")
