import asyncio
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.security import get_current_user

router = APIRouter()
logger = logging.getLogger("omnimex.external")
SUPPORTED_CURRENCIES = {"MXN", "USD", "EUR"}
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
FRANKFURTER_URL = "https://api.frankfurter.app/latest"
OPEN_ER_API_URL = "https://open.er-api.com/v6/latest"


async def _get_json_with_retries(client: httpx.AsyncClient, url: str, *, params=None) -> dict:
    last_error = None
    for attempt in range(2):
        try:
            response = await client.get(url, params=params)
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict):
                raise ValueError("El proveedor devolvió un formato JSON inválido.")
            return payload
        except httpx.HTTPStatusError as exc:
            last_error = exc
            if exc.response.status_code < 500 and exc.response.status_code != 429:
                raise
        except (httpx.TimeoutException, httpx.TransportError, ValueError) as exc:
            last_error = exc
        if attempt == 0:
            await asyncio.sleep(0.2)
    raise last_error


def _exchange_rates(payload: dict, base: str, amount: float) -> dict[str, float]:
    if "rates" in payload:
        source_rates = payload["rates"]
    elif payload.get("result") == "success":
        source_rates = payload.get("conversion_rates", {})
    else:
        raise ValueError("El proveedor no devolvió tasas de cambio.")
    if not isinstance(source_rates, dict):
        raise ValueError("El proveedor devolvió tasas de cambio inválidas.")
    rates = {base: amount}
    for currency in SUPPORTED_CURRENCIES - {base}:
        value = source_rates.get(currency)
        if not isinstance(value, (int, float)) or value <= 0:
            raise ValueError(f"Falta la tasa de cambio para {currency}.")
        rates[currency] = float(value) * amount
    return rates


def _provider_failure(error: Exception) -> str:
    if isinstance(error, httpx.HTTPStatusError):
        return f"HTTP {error.response.status_code}"
    if isinstance(error, httpx.TimeoutException):
        return "timeout"
    if isinstance(error, ValueError):
        return str(error)
    return "error de conexión"


@router.get("/exchange")
async def exchange_rates(
    request: Request,
    amount: float = Query(default=1, gt=0, le=1_000_000),
    base: str = Query(default="MXN", pattern="^(MXN|USD|EUR)$"),
    user=Depends(get_current_user),
):
    base = base.upper()
    targets = sorted(SUPPORTED_CURRENCIES - {base})
    configured_endpoint = request.app.state.settings.exchange_rate_base_url.rstrip("/")
    endpoint = configured_endpoint if configured_endpoint.endswith("/latest") else f"{configured_endpoint}/latest"
    params = {"from": base, "to": ",".join(targets), "amount": 1}
    try:
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=True) as client:
            try:
                payload = await _get_json_with_retries(client, endpoint or FRANKFURTER_URL, params=params)
                rates = _exchange_rates(payload, base, amount)
                date = payload.get("date")
                provider = "Frankfurter"
            except (httpx.HTTPError, ValueError, KeyError, TypeError) as frankfurter_error:
                logger.warning(
                    "Frankfurter no disponible (%s); intentando open.er-api.com.",
                    _provider_failure(frankfurter_error),
                )
                try:
                    fallback = f"{OPEN_ER_API_URL}/{base}"
                    payload = await _get_json_with_retries(client, fallback)
                    rates = _exchange_rates(payload, base, amount)
                    date = payload.get("time_last_update_utc")
                    provider = "open.er-api.com"
                except (httpx.HTTPError, ValueError, KeyError, TypeError) as fallback_error:
                    logger.error(
                        "Fallaron ambos proveedores de tipo de cambio: Frankfurter (%s), open.er-api.com (%s).",
                        _provider_failure(frankfurter_error),
                        _provider_failure(fallback_error),
                    )
                    raise HTTPException(
                        status_code=502,
                        detail=(
                            "No fue posible obtener el tipo de cambio. "
                            f"Frankfurter: {_provider_failure(frankfurter_error)}; "
                            f"open.er-api.com: {_provider_failure(fallback_error)}."
                        ),
                    ) from fallback_error
    except HTTPException:
        raise
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Tiempo de espera agotado en los proveedores de tipo de cambio.") from exc
    return {"base": base, "amount": amount, "date": date, "provider": provider, "rates": rates}


@router.get("/weather")
async def current_weather(
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180),
    user=Depends(get_current_user),
):
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                WEATHER_URL,
                params={
                    "latitude": latitude,
                    "longitude": longitude,
                    "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
                },
            )
            response.raise_for_status()
        return response.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Tiempo de espera agotado consultando el clima.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="No fue posible consultar el clima.") from exc
