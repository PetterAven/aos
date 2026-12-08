import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.security import get_current_user

router = APIRouter()
SUPPORTED_CURRENCIES = {"MXN", "USD", "EUR"}
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
FRANKFURTER_URL = "https://api.frankfurter.app/latest"


@router.get("/exchange")
async def exchange_rates(
    request: Request,
    amount: float = Query(gt=0, le=1_000_000),
    base: str = Query(default="MXN", pattern="^(MXN|USD|EUR)$"),
    user=Depends(get_current_user),
):
    base = base.upper()
    targets = sorted(SUPPORTED_CURRENCIES - {base})
    endpoint = f"{request.app.state.settings.exchange_rate_base_url}/latest"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(
                endpoint or FRANKFURTER_URL,
                params={"from": base, "to": ",".join(targets), "amount": amount},
            )
            response.raise_for_status()
        payload = response.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Tiempo de espera agotado consultando el tipo de cambio.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="No fue posible consultar el tipo de cambio.") from exc
    rates = {base: amount}
    rates.update({currency: float(value) for currency, value in payload.get("rates", {}).items()})
    return {"base": base, "amount": amount, "date": payload.get("date"), "rates": rates}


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
