from datetime import datetime, timedelta, timezone

import httpx
from jose import jwt

from app.security import ALGORITHM
from app.settings import Settings


class ProductsClient:
    def __init__(self, base_url: str, settings: Settings, client=None):
        self.base_url = base_url.rstrip("/")
        self.settings = settings
        self.client = client

    def _service_token(self, scope: str) -> str:
        now = datetime.now(timezone.utc)
        return jwt.encode(
            {
                "sub": "backend-ventas",
                "role": "Vendedor",
                "service": "backend-ventas",
                "scope": [scope],
                "iss": self.settings.jwt_issuer,
                "iat": now,
                "exp": now + timedelta(minutes=5),
            },
            self.settings.jwt_secret,
            algorithm=ALGORITHM,
        )

    async def _request(self, method: str, path: str, *, token: str, json=None):
        if not self.base_url:
            raise RuntimeError("PRODUCTS_SERVICE_URL no está configurado.")
        if self.client is not None:
            return await self.client.request(
                method,
                f"{self.base_url}{path}",
                headers={"Authorization": f"Bearer {token}"},
                json=json,
            )
        async with httpx.AsyncClient(timeout=5.0) as client:
            return await client.request(
                method,
                f"{self.base_url}{path}",
                headers={"Authorization": f"Bearer {token}"},
                json=json,
            )

    async def get_product(self, product_id: str, user_token: str):
        response = await self._request("GET", f"/api/products/{product_id}", token=user_token)
        response.raise_for_status()
        return response.json()["data"]

    async def list_products(self, user_token: str, *, categoria_id: str | None = None, limit: int = 500):
        gathered = []
        page_size = 100
        while len(gathered) < limit:
            params = {"limit": min(page_size, limit - len(gathered)), "offset": len(gathered)}
            if categoria_id:
                params["categoria_id"] = categoria_id
            if self.client is not None:
                response = await self.client.get(
                    f"{self.base_url}/api/products",
                    params=params,
                    headers={"Authorization": f"Bearer {user_token}"},
                )
            else:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    response = await client.get(
                        f"{self.base_url}/api/products",
                        params=params,
                        headers={"Authorization": f"Bearer {user_token}"},
                    )
            response.raise_for_status()
            page = response.json()["data"]
            gathered.extend(page)
            if len(page) < params["limit"]:
                break
        return gathered

    async def decrement_stock(self, items: list[dict]):
        response = await self._request(
            "POST",
            "/api/products/internal/stock/decrement",
            token=self._service_token("inventory:decrement"),
            json={"items": items},
        )
        response.raise_for_status()

    async def compensate_stock(self, items: list[dict]):
        response = await self._request(
            "POST",
            "/api/products/internal/stock/restock",
            token=self._service_token("inventory:compensate"),
            json={"items": items},
        )
        response.raise_for_status()
