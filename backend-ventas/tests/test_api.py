from bson import ObjectId
from fastapi.testclient import TestClient
import httpx
import pytest

from app.main import create_app
from app.models import LoginRequest, UserCreate, UserUpdate
from app.security import create_access_token
from app.settings import Settings

TEST_SETTINGS = Settings(jwt_secret="test-secret-with-more-than-thirty-two-characters")


def test_health_endpoint_reports_missing_database():
    client = TestClient(create_app(settings=TEST_SETTINGS))
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["database"] == "unavailable"


def test_startup_fails_clearly_when_products_service_url_is_missing():
    app = create_app(settings=Settings(jwt_secret=TEST_SETTINGS.jwt_secret))

    with pytest.raises(RuntimeError, match="PRODUCTS_SERVICE_URL no está configurado"):
        with TestClient(app):
            pass


def test_health_endpoint_pings_mongodb():
    class HealthyDatabase:
        async def command(self, operation):
            assert operation == "ping"
            return {"ok": 1}

    client = TestClient(create_app(settings=TEST_SETTINGS, database=HealthyDatabase()))
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"


def test_health_endpoint_reports_mongodb_failure():
    class UnavailableDatabase:
        async def command(self, operation):
            raise RuntimeError("offline")

    client = TestClient(create_app(settings=TEST_SETTINGS, database=UnavailableDatabase()))
    response = client.get("/health")
    assert response.status_code == 503
    assert response.json()["database"] == "unavailable"


def test_login_rejects_malformed_email():
    app = create_app(settings=TEST_SETTINGS)
    app.state.user_repository = object()
    client = TestClient(app)
    response = client.post("/api/auth/login", json={"email": "no-es-email", "password": "x"})
    assert response.status_code == 422


def test_email_models_accept_standard_project_accounts():
    email = "admin@omnimex.com"
    assert LoginRequest(email=email, password="password").email == email
    assert UserCreate(
        nombre="Administrador",
        email=email,
        password="long-enough-password",
        role="Administrador",
    ).email == email
    assert UserUpdate(email=email).email == email


def test_user_name_rejects_blank_text():
    with pytest.raises(ValueError):
        UserCreate(
            nombre="   ",
            email="vendedor@omnimex.com",
            password="long-enough-password",
            role="Vendedor",
        )
    with pytest.raises(ValueError):
        UserUpdate(nombre="   ")


def test_consultant_cannot_access_admin_only_forecast():
    client = TestClient(create_app(settings=TEST_SETTINGS))
    token = create_access_token("507f1f77bcf86cd799439011", "Consultor", TEST_SETTINGS)
    response = client.get(
        "/api/ai/replenishment",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 403


def test_sale_rejects_non_positive_quantity():
    app = create_app(settings=TEST_SETTINGS)
    app.state.user_repository = object()
    app.state.sale_repository = object()
    app.state.products_client = object()
    client = TestClient(app)
    token = create_access_token("507f1f77bcf86cd799439011", "Vendedor", TEST_SETTINGS)
    response = client.post(
        "/api/sales",
        headers={"Authorization": f"Bearer {token}"},
        json={"items": [{"producto_id": "00000000-0000-4000-8000-000000000001", "cantidad": 0}]},
    )
    assert response.status_code == 422


class FakeUsers:
    async def get_by_id(self, user_id):
        return {"_id": ObjectId(user_id), "role": "Vendedor"}


class FakeSales:
    def __init__(self, fail_create=False):
        self.fail_create = fail_create
        self.document = None

    async def create(self, document):
        if self.fail_create:
            raise RuntimeError("MongoDB no disponible")
        self.document = document

    async def get_by_id(self, sale_id):
        return self.document


class FakeProducts:
    def __init__(self, fail_decrement=False, missing_product=False):
        self.fail_decrement = fail_decrement
        self.missing_product = missing_product
        self.decremented = []
        self.compensated = []

    async def get_product(self, product_id, user_token):
        if self.missing_product:
            request = httpx.Request("GET", "http://products/api/products/" + product_id)
            response = httpx.Response(404, request=request)
            raise httpx.HTTPStatusError("not found", request=request, response=response)
        return {"id": product_id, "nombre": "Arroz 1 kg", "precio": 29.99}

    async def decrement_stock(self, items):
        if self.fail_decrement:
            request = httpx.Request("POST", "http://products/internal/stock/decrement")
            response = httpx.Response(409, request=request)
            raise httpx.HTTPStatusError("stock insuficiente", request=request, response=response)
        self.decremented.extend(items)

    async def compensate_stock(self, items):
        self.compensated.extend(items)


def sale_request(app, items, products, sales):
    app.state.user_repository = FakeUsers()
    app.state.sale_repository = sales
    app.state.products_client = products
    token = create_access_token("507f1f77bcf86cd799439011", "Vendedor", TEST_SETTINGS)
    return TestClient(app).post(
        "/api/sales",
        headers={"Authorization": f"Bearer {token}"},
        json={"items": items},
    )


def test_sale_persists_snapshot_and_discounts_inventory():
    app = create_app(settings=TEST_SETTINGS)
    products = FakeProducts()
    sales = FakeSales()
    response = sale_request(
        app,
        [{"producto_id": "00000000-0000-4000-8000-000000000001", "cantidad": 2}],
        products,
        sales,
    )
    assert response.status_code == 201
    assert response.json()["data"]["total"] == 59.98
    assert products.decremented == [{
        "producto_id": "00000000-0000-4000-8000-000000000001",
        "cantidad": 2,
    }]
    assert sales.document["items"][0]["nombre"] == "Arroz 1 kg"


def test_sale_refuses_insufficient_stock_without_persisting():
    app = create_app(settings=TEST_SETTINGS)
    products = FakeProducts(fail_decrement=True)
    sales = FakeSales()
    response = sale_request(
        app,
        [{"producto_id": "00000000-0000-4000-8000-000000000001", "cantidad": 2}],
        products,
        sales,
    )
    assert response.status_code == 409
    assert sales.document is None
    assert products.compensated == []


def test_sale_rejects_nonexistent_product_without_discount_or_persisting():
    app = create_app(settings=TEST_SETTINGS)
    products = FakeProducts(missing_product=True)
    sales = FakeSales()
    response = sale_request(
        app,
        [{"producto_id": "00000000-0000-4000-8000-000000000001", "cantidad": 1}],
        products,
        sales,
    )
    assert response.status_code == 404
    assert products.decremented == []
    assert sales.document is None


def test_sale_compensates_stock_when_mongo_insert_fails():
    app = create_app(settings=TEST_SETTINGS)
    products = FakeProducts()
    sales = FakeSales(fail_create=True)
    response = sale_request(
        app,
        [{"producto_id": "00000000-0000-4000-8000-000000000001", "cantidad": 2}],
        products,
        sales,
    )
    assert response.status_code == 503
    assert response.json()["detail"] == "No se pudo guardar la venta; el inventario fue restaurado."
    assert products.compensated == products.decremented
