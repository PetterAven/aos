from bson import ObjectId
from fastapi.testclient import TestClient
import httpx

from app.main import create_app
from app.security import create_access_token
from app.settings import Settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-with-more-than-thirty-two-characters",
    gemini_api_key="test-key",
    gemini_model="gemini-3.8-flash",
)


class FakeProducts:
    async def list_products(self, user_token, *, limit):
        return [{
            "id": "laptop-1",
            "nombre": "Laptop 14 pulgadas",
            "sku": "OMX-TE-001",
            "precio": 15000,
            "stock": 3,
        }]


class FakeSales:
    async def list(self, filters, limit):
        return []


def _client():
    app = create_app(settings=TEST_SETTINGS, products_client=FakeProducts())
    app.state.sale_repository = FakeSales()
    token = create_access_token(str(ObjectId()), "Vendedor", TEST_SETTINGS)
    return TestClient(app), {"Authorization": f"Bearer {token}"}


def test_assistant_uses_api_key_header_and_configured_model(monkeypatch):
    observed = {}

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            observed["timeout"] = kwargs["timeout"]

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json):
            observed.update(url=url, headers=headers, body=json)
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": "Sí, hay 3 laptops."}]}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr("app.routes.forecast.httpx.AsyncClient", FakeAsyncClient)
    client, auth = _client()
    response = client.post(
        "/api/ai/assistant",
        headers=auth,
        json={"message": "¿tienes laptops en stock?"},
    )

    assert response.status_code == 200
    assert response.json()["answer"] == "Sí, hay 3 laptops."
    assert response.json()["model"] == "gemini-3.8-flash"
    assert observed["url"].endswith("/models/gemini-3.8-flash:generateContent")
    assert observed["headers"]["x-goog-api-key"] == "test-key"
    assert "key" not in observed["url"]
    assert "laptop" in observed["body"]["contents"][0]["parts"][0]["text"].lower()
    assert observed["body"]["generationConfig"]["maxOutputTokens"] == 300


def test_assistant_falls_back_to_gemini_flash_and_limits_product_context(monkeypatch):
    observed = []

    class ManyProducts:
        async def list_products(self, user_token, *, limit):
            return [
                {
                    "id": f"product-{index}",
                    "nombre": "Aguacate Hass" if index == 14 else f"Producto {index}",
                    "sku": f"SKU-{index}",
                    "precio": 10 + index,
                    "stock": 5,
                }
                for index in range(15)
            ]

    class FallbackSales(FakeSales):
        pass

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json):
            observed.append((url, headers, json))
            if len(observed) == 1:
                return httpx.Response(
                    503,
                    json={"error": {"message": "temporal"}},
                    request=httpx.Request("POST", url),
                )
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": "El aguacate cuesta $24."}]}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr("app.routes.forecast.httpx.AsyncClient", FakeAsyncClient)
    settings = Settings(
        jwt_secret=TEST_SETTINGS.jwt_secret,
        gemini_api_key="test-key",
        gemini_model="gemini-primary",
    )
    app = create_app(settings=settings, products_client=ManyProducts())
    app.state.sale_repository = FallbackSales()
    token = create_access_token(str(ObjectId()), "Vendedor", settings)
    client = TestClient(app)
    response = client.post(
        "/api/ai/assistant",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": "¿qué precio tiene el aguacate?"},
    )

    assert response.status_code == 200
    assert response.json()["model"] == "gemini-3.8-flash"
    assert [entry[0].rsplit("/", 1)[-1] for entry in observed] == [
        "gemini-primary:generateContent",
        "gemini-3.8-flash:generateContent",
    ]
    assert all(entry[1]["x-goog-api-key"] == "test-key" for entry in observed)
    prompt = observed[-1][2]["contents"][0]["parts"][0]["text"]
    assert prompt.count("'nombre':") == 1
    assert "Aguacate Hass" in prompt
    assert observed[-1][2]["generationConfig"]["maxOutputTokens"] == 300


def test_assistant_falls_back_to_gemini_flash_after_timeout(monkeypatch):
    observed_models = []

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json):
            observed_models.append(url.rsplit("/models/", 1)[-1])
            if len(observed_models) == 1:
                raise httpx.TimeoutException("primary timeout")
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": "Hay aguacate."}]}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr("app.routes.forecast.httpx.AsyncClient", FakeAsyncClient)
    settings = Settings(
        jwt_secret=TEST_SETTINGS.jwt_secret,
        gemini_api_key="test-key",
        gemini_model="gemini-primary",
    )
    app = create_app(settings=settings, products_client=FakeProducts())
    app.state.sale_repository = FakeSales()
    token = create_access_token(str(ObjectId()), "Vendedor", settings)
    response = TestClient(app).post(
        "/api/ai/assistant",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": "¿qué precio tiene el aguacate?"},
    )

    assert response.status_code == 200
    assert response.json()["model"] == "gemini-3.8-flash"
    assert observed_models == [
        "gemini-primary:generateContent",
        "gemini-3.8-flash:generateContent",
    ]


def test_assistant_returns_provider_error_message(monkeypatch):
    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, **kwargs):
            return httpx.Response(
                400,
                json={"error": {"message": "Model gemini-3.8-flash is not available for this API key."}},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr("app.routes.forecast.httpx.AsyncClient", FakeAsyncClient)
    client, auth = _client()
    response = client.post(
        "/api/ai/assistant",
        headers=auth,
        json={"message": "¿tienes laptops en stock?"},
    )

    assert response.status_code == 502
    assert response.json()["detail"] == (
        "Gemini rechazó la solicitud (HTTP 400): "
        "Model gemini-3.8-flash is not available for this API key."
    )
