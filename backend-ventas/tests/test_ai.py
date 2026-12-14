from bson import ObjectId
from fastapi.testclient import TestClient
import httpx

from app.main import create_app
from app.security import create_access_token
from app.settings import Settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-with-more-than-thirty-two-characters",
    groq_api_key="groq-test-key",
    groq_model="llama-3.1-8b-instant",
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


def _client(sales=None):
    app = create_app(settings=TEST_SETTINGS, products_client=FakeProducts())
    app.state.sale_repository = sales or FakeSales()
    token = create_access_token(str(ObjectId()), "Vendedor", TEST_SETTINGS)
    return TestClient(app), {"Authorization": f"Bearer {token}"}


def test_assistant_resolves_cross_sale_from_full_catalog(monkeypatch):
    observed = {}

    catalog = [{
        "id": f"producto-{index}",
        "nombre": f"Producto {index}",
        "sku": f"SKU-{index}",
        "precio": 10 + index,
        "stock": 20 + index,
    } for index in range(1, 12)]
    catalog.append({
        "id": "aceite-real-id",
        "nombre": "Aceite vegetal 850 ml",
        "sku": "OMX-ACEITE-850",
        "precio": 54.50,
        "stock": 7,
    })

    class FullCatalogProducts:
        async def list_products(self, user_token, *, limit):
            return catalog

    class CrossSaleHistory:
        async def list(self, filters, limit):
            return [
                {
                    "items": [
                        {"producto_id": "producto-1", "nombre": "Producto 1"},
                        {"producto_id": "aceite-id-historico", "nombre": "Aceite vegetal 850 ml"},
                        {"producto_id": "eliminado-id", "nombre": "Producto eliminado"},
                    ]
                }
            ]

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json=None, **kwargs):
            observed["body"] = json
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": "Puedes vender aceite vegetal con el producto comprado."}}]},
                request=httpx.Request("POST", url),
            )

    monkeypatch.setattr("app.routes.forecast.httpx.AsyncClient", FakeAsyncClient)
    app = create_app(settings=TEST_SETTINGS, products_client=FullCatalogProducts())
    app.state.sale_repository = CrossSaleHistory()
    token = create_access_token(str(ObjectId()), "Vendedor", TEST_SETTINGS)
    client = TestClient(app)
    response = client.post(
        "/api/ai/assistant",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": "¿qué tienes del producto 1?"},
    )

    assert response.status_code == 200
    prompt = observed["body"]["messages"][1]["content"]
    assert "Aceite vegetal 850 ml" in prompt
    assert "54.5" in prompt
    assert "stock" in prompt
    assert "7" in prompt
    assert "Producto eliminado" not in prompt


def test_assistant_uses_groq_primary(monkeypatch):
    observed = {}

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json=None, **kwargs):
            observed["url"] = url
            observed["headers"] = headers
            observed["body"] = json
            return httpx.Response(
                200,
                json={"choices": [{"message": {"content": "Sí, hay 3 laptops en Groq."}}]},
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
    assert response.json()["answer"] == "Sí, hay 3 laptops en Groq."
    assert "Groq" in response.json()["model"]
    assert "chat/completions" in observed["url"]
    assert observed["headers"]["Authorization"] == "Bearer groq-test-key"


def test_assistant_falls_back_to_gemini_when_groq_fails(monkeypatch):
    observed_urls = []

    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, *, headers, json=None, **kwargs):
            observed_urls.append(url)
            if "chat/completions" in url:
                return httpx.Response(
                    503,
                    json={"error": {"message": "groq error"}},
                    request=httpx.Request("POST", url),
                )
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": "Sí, hay laptops en Gemini."}]}}]},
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
    assert response.json()["answer"] == "Sí, hay laptops en Gemini."
    assert "Gemini" in response.json()["model"]
    assert any("chat/completions" in u for u in observed_urls)
    assert any("generateContent" in u for u in observed_urls)


def test_assistant_falls_back_to_catalog_when_all_ai_fail(monkeypatch):
    class FakeAsyncClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, **kwargs):
            return httpx.Response(
                500,
                json={"error": "down"},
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
    assert "El asistente IA tardó demasiado; te muestro los datos del catálogo" in response.json()["answer"]
    assert response.json()["model"] == "fallback-catalog"
