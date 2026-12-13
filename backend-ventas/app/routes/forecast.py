import logging
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

import httpx
import numpy as np
import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Request

from app.dependencies import get_products_client, get_sale_repository
from app.models import ChatRequest
from app.security import get_current_user, require_roles

router = APIRouter()
logger = logging.getLogger("omnimex.ai")
CHAT_SYSTEM_PROMPT = (
    "Eres el asistente de Omnimex para una tienda de abarrotes. Responde en español, "
    "de forma breve y útil (máximo 120 palabras). Usa únicamente los productos, precios, "
    "existencias e historial incluidos en el contexto; nunca inventes disponibilidad o precios. "
    "Sugiere venta cruzada solo cuando el historial la respalde. Si falta información, dilo."
)


def _provider_error_message(response: httpx.Response) -> str:
    try:
        message = response.json().get("error", {}).get("message")
    except (ValueError, AttributeError):
        message = None
    return message.strip()[:300] if isinstance(message, str) and message.strip() else "respuesta de error sin detalle"


@router.post("/assistant")
async def assistant(
    payload: ChatRequest,
    request: Request,
    user=Depends(require_roles("Administrador", "Vendedor")),
    products=Depends(get_products_client),
    sales=Depends(get_sale_repository),
):
    settings = request.app.state.settings
    if not settings.gemini_api_key:
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY no está configurada.")
    token = request.headers.get("Authorization", "").partition(" ")[2]
    try:
        catalog = await products.list_products(token, limit=500)
        history = await sales.list({}, limit=100)
    except Exception as exc:
        logger.exception("No se pudo preparar el contexto del asistente.")
        raise HTTPException(status_code=502, detail="No se pudo consultar el contexto de productos y ventas.") from exc

    cross_sales: Counter[tuple[str, str]] = Counter()
    product_names = {str(item["id"]): item["nombre"] for item in catalog}
    for sale in history:
        ids = sorted({str(item["producto_id"]) for item in sale.get("items", [])})
        for index, first in enumerate(ids):
            for second in ids[index + 1:]:
                cross_sales[(first, second)] += 1
    recommendations = [
        {
            "productos": [product_names.get(first, first), product_names.get(second, second)],
            "ventas_juntas": count,
        }
        for (first, second), count in cross_sales.most_common(8)
    ]
    stop_words = {"cuanto", "cuesta", "precio", "hay", "tienes", "tiene", "producto", "productos",
                  "para", "con", "del", "las", "los", "una", "uno", "que", "quiero", "necesito",
                  "recomienda", "recomendar", "hola", "por", "favor", "vender", "disponible"}
    terms = [term for term in re.findall(r"[a-záéíóúñ0-9]+", payload.message.lower()) if term not in stop_words]
    matches = []
    for item in catalog:
        searchable = f"{item['nombre']} {item['sku']}".lower()
        relevance = sum(term in searchable for term in terms)
        if relevance:
            matches.append((relevance, item))
    matches.sort(key=lambda match: (-match[0], match[1]["nombre"].casefold()))
    selected_products = [item for _, item in matches[:10]] or catalog[:10]
    context = {
        "catalogo": [
            {
                "nombre": item["nombre"],
                "precio": item["precio"],
                "stock": item["stock"],
            }
            for item in selected_products
        ],
        "productos_comprados_juntos": recommendations,
    }
    body = {
        "system_instruction": {"parts": [{"text": CHAT_SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{
            "text": f"Contexto fiable de Omnimex:\n{context}\n\nPregunta: {payload.message}"
        }]}],
        "generationConfig": {"maxOutputTokens": 300, "temperature": 0.3},
    }
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            models = [settings.gemini_model]
            fallback_model = "gemini-3.8-flash"
            if fallback_model not in models:
                models.append(fallback_model)
            for model in models:
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model}:generateContent"
                )
                try:
                    response = await client.post(
                        url,
                        headers={"x-goog-api-key": settings.gemini_api_key},
                        json=body,
                    )
                    response.raise_for_status()
                except httpx.HTTPStatusError as exc:
                    if model == models[-1]:
                        raise
                    logger.warning(
                        "Gemini model %s falló con HTTP %s; intentando %s.",
                        model,
                        exc.response.status_code,
                        fallback_model,
                    )
                    continue
                except httpx.RequestError:
                    if model == models[-1]:
                        raise
                    logger.warning(
                        "No se pudo consultar Gemini model %s; intentando %s.",
                        model,
                        fallback_model,
                    )
                    continue
                break
        answer = response.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    except httpx.TimeoutException as exc:
        logger.warning("Gemini agotó el tiempo de respuesta.")
        raise HTTPException(
            status_code=504,
            detail="Gemini no respondió dentro de 12 segundos; intenta nuevamente.",
        ) from exc
    except httpx.HTTPStatusError as exc:
        provider_message = _provider_error_message(exc.response)
        logger.warning(
            "Gemini respondió HTTP %s: %s",
            exc.response.status_code,
            provider_message,
        )
        raise HTTPException(
            status_code=502,
            detail=f"Gemini rechazó la solicitud (HTTP {exc.response.status_code}): {provider_message}",
        ) from exc
    except httpx.RequestError as exc:
        logger.warning("No se pudo conectar con Gemini: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="No se pudo conectar con Gemini; revisa la conectividad del proveedor e intenta nuevamente.",
        ) from exc
    except (KeyError, IndexError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Respuesta inválida del proveedor de IA.") from exc
    return {"answer": answer, "model": model}


@router.get("/replenishment")
async def replenishment(
    request: Request,
    user=Depends(require_roles("Administrador")),
    products=Depends(get_products_client),
    sales=Depends(get_sale_repository),
):
    token = request.headers.get("Authorization", "").partition(" ")[2]
    try:
        catalog = await products.list_products(token, limit=500)
        since = datetime.now(timezone.utc) - timedelta(days=60)
        history = await sales.list({"desde": since}, limit=1000)
    except Exception as exc:
        logger.exception("No se pudo obtener datos para el pronóstico.")
        raise HTTPException(status_code=502, detail="No se pudieron consultar inventario o ventas.") from exc

    product_sales: dict[str, Counter] = defaultdict(Counter)
    for sale in history:
        sale_date = sale.get("fecha")
        if not sale_date:
            continue
        day = sale_date.date() if isinstance(sale_date, datetime) else datetime.fromisoformat(str(sale_date)).date()
        for item in sale.get("items", []):
            product_sales[str(item["producto_id"])][day] += int(item["cantidad"])
    days = pd.date_range(end=pd.Timestamp.now(tz="UTC").normalize(), periods=30, freq="D")
    forecast = []
    for product in catalog:
        product_id = str(product["id"])
        daily = pd.Series(
            [product_sales[product_id].get(day.date(), 0) for day in days],
            index=days,
            dtype="float64",
        )
        average = float(daily.tail(7).mean())
        predicted = average
        if int(daily.sum()) >= 2:
            x = np.arange(len(daily), dtype=float)
            predicted = max(0.0, float(np.polyfit(x, daily.to_numpy(), 1)[0] * 7 + average))
        stock = int(product["stock"])
        days_remaining = round(stock / predicted, 1) if predicted > 0 else None
        if predicted <= 0 or (days_remaining is not None and days_remaining > 30):
            continue
        recommendation = (
            f"Reabastecer al menos {max(1, int(np.ceil(predicted * 14 - stock)))} unidades."
            if days_remaining <= 14
            else "Monitorear la demanda; considerar compra preventiva."
        )
        forecast.append({
            "producto_id": product_id,
            "nombre": product["nombre"],
            "unidades_vendidas": int(daily.sum()),
            "promedio_diario": round(predicted, 2),
            "dias_hasta_agotarse": days_remaining,
            "recomendacion": recommendation,
        })
    forecast.sort(key=lambda product: product["dias_hasta_agotarse"] or 99999)
    return {"data": forecast[:100], "periodo_dias": 30}
