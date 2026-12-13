import logging
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

import httpx
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.dependencies import get_products_client, get_sale_repository, get_user_repository
from app.models import SaleCreate
from app.repositories import public_sale
from app.security import require_roles

router = APIRouter()
logger = logging.getLogger("omnimex.sales")


def _sale_date(value: str | None, field: str):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Filtro {field} debe ser ISO-8601.") from exc
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_sale(
    payload: SaleCreate,
    request: Request,
    user=Depends(require_roles("Administrador", "Vendedor")),
    users=Depends(get_user_repository),
    sales=Depends(get_sale_repository),
    products=Depends(get_products_client),
):
    seller = await users.get_by_id(user["id"])
    if not seller or seller.get("role") not in ("Vendedor", "Administrador"):
        raise HTTPException(status_code=403, detail="El vendedor no existe o no tiene un rol habilitado.")

    quantities: dict[str, int] = {}
    for line in payload.items:
        product_id = str(line.producto_id)
        quantities[product_id] = quantities.get(product_id, 0) + line.cantidad

    user_token = request.headers["Authorization"].split(" ", 1)[1]
    product_details = []
    inventory_items = []
    total = Decimal("0.00")
    try:
        for product_id, quantity in quantities.items():
            product = await products.get_product(product_id, user_token)
            unit_price = Decimal(str(product["precio"])).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            total += unit_price * quantity
            product_details.append({
                "producto_id": product_id,
                "nombre": product["nombre"],
                "cantidad": quantity,
                "precio_unitario": float(unit_price),
            })
            inventory_items.append({"producto_id": product_id, "cantidad": quantity})
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Uno de los productos no existe.") from exc
        raise HTTPException(status_code=502, detail="El servicio de productos rechazó la consulta.") from exc
    except (httpx.TimeoutException, httpx.ConnectError) as exc:
        raise HTTPException(status_code=503, detail="El servicio de productos no está disponible.") from exc
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Respuesta inválida del servicio de productos.") from exc

    try:
        await products.decrement_stock(inventory_items)
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 409:
            raise HTTPException(status_code=409, detail="Stock insuficiente; no se creó la venta.") from exc
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Uno de los productos no existe.") from exc
        raise HTTPException(status_code=502, detail="No se pudo descontar el inventario.") from exc
    except (httpx.TimeoutException, httpx.ConnectError) as exc:
        raise HTTPException(status_code=503, detail="No se pudo confirmar el descuento de inventario.") from exc

    sale_id = ObjectId()
    document = {
        "_id": sale_id,
        "vendedor_id": str(seller["_id"]),
        "vendedor_nombre": seller.get("nombre", str(seller["_id"])),
        "items": product_details,
        "total": float(total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)),
        "fecha": datetime.now(timezone.utc),
        "estado": "completada",
    }
    try:
        await sales.create(document)
    except Exception as persist_error:
        logger.exception("Fallo al guardar venta %s; verificando resultado y compensando.", sale_id)
        try:
            existing = await sales.get_by_id(str(sale_id))
        except Exception as check_error:
            logger.exception("No se pudo verificar venta %s tras error de MongoDB.", sale_id)
            raise HTTPException(
                status_code=500,
                detail="Resultado de persistencia incierto; se requiere revisión manual.",
            ) from check_error
        if existing:
            return {"data": public_sale(existing)}
        try:
            await products.compensate_stock(inventory_items)
        except Exception as compensation_error:
            logger.exception("Falló la compensación de inventario para venta %s.", sale_id)
            raise HTTPException(
                status_code=500,
                detail="No se guardó la venta y falló la compensación; se requiere revisión manual.",
            ) from compensation_error
        raise HTTPException(
            status_code=503,
            detail="No se pudo guardar la venta; el inventario fue restaurado.",
        ) from persist_error
    return {"data": public_sale(document)}


@router.get("")
async def list_sales(
    vendedor_id: str | None = None,
    desde: str | None = Query(default=None),
    hasta: str | None = Query(default=None),
    producto_id: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    user=Depends(require_roles("Administrador", "Vendedor", "Consultor")),
    sales=Depends(get_sale_repository),
    request: Request = None,
):
    filters = {
        "vendedor_id": vendedor_id,
        "desde": _sale_date(desde, "desde"),
        "hasta": _sale_date(hasta, "hasta"),
        "producto_id": producto_id,
    }
    if filters["desde"] and filters["hasta"] and filters["desde"] > filters["hasta"]:
        raise HTTPException(status_code=400, detail="El rango de fechas es inválido.")
    if user["role"] == "Vendedor":
        filters["vendedor_id"] = user["id"]
    records = await sales.list(filters, limit=limit)
    user_ids = []
    for record in records:
        vid = record.get("vendedor_id")
        if vid and ObjectId.is_valid(vid) and vid not in user_ids:
            user_ids.append(ObjectId(vid))
    user_names = {}
    if user_ids and request and hasattr(request.app.state, "database"):
        user_docs = await request.app.state.database["users"].find({"_id": {"$in": user_ids}}).to_list(length=len(user_ids))
        user_names = {str(u["_id"]): u["nombre"] for u in user_docs}
    data = []
    for record in records:
        pub = public_sale(record)
        pub["vendedor_nombre"] = user_names.get(pub["vendedor_id"], pub.get("vendedor_nombre", pub["vendedor_id"]))
        data.append(pub)
    return {"data": data}
