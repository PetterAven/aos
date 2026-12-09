# APIs externas

## Tipo de cambio — Frankfurter

- URL: `https://api.frankfurter.app/latest`
- Método/parámetros: `GET`, `from=MXN`, `to=USD,EUR`, `amount=1`. El backend limita `base` a MXN/USD/EUR y el importe a un rango positivo.
- Ejemplo: `GET https://api.frankfurter.app/latest?from=MXN&to=USD,EUR&amount=1`
- Ejemplo de respuesta (valores y fecha cambian con el proveedor):

```json
{"amount":1.0,"base":"MXN","date":"2026-12-07","rates":{"EUR":0.05,"USD":0.06}}
```

- Uso: `GET /api/external/exchange`; web y móvil muestran tasa y convierten los precios/totales visibles a MXN, USD o EUR. Se requiere sesión JWT.
- Errores: timeout de 5 s → HTTP 504; indisponibilidad o respuesta HTTP no exitosa → HTTP 502. La UI presenta error, no inventa una tasa.

## Clima — Open-Meteo

- URL: `https://api.open-meteo.com/v1/forecast`
- Método/parámetros: `GET`, `latitude` entre -90 y 90, `longitude` entre -180 y 180, `current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`.
- Ejemplo: `GET https://api.open-meteo.com/v1/forecast?latitude=19.4&longitude=-99.1&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`
- Ejemplo de respuesta:

```json
{"latitude":19.4,"longitude":-99.1,"current":{"temperature_2m":22.4,"relative_humidity_2m":45,"weather_code":1,"wind_speed_10m":8.1}}
```

- Uso: `GET /api/external/weather`, widget del dashboard web y móvil; el usuario proporciona coordenadas para evitar asumir una ubicación.
- Errores: timeout de 5 s → HTTP 504; respuesta de red/proveedor inválida → HTTP 502; coordenadas inválidas → HTTP 422.

## IA conversacional — Gemini API

El asistente consume `https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent`. La clave se recibe de `GEMINI_API_KEY`, nunca desde el cliente. Límite de salida: 300 tokens; timeout: 12 s. Consulte [agente-ia.md](./agente-ia.md) para el contexto y manejo de errores.

## Verificación observada

El 2026-12-09 se consultaron directamente los endpoints públicos: Frankfurter respondió con fecha/tasas para MXN → USD/EUR y Open-Meteo devolvió temperatura, humedad, código de clima y velocidad del viento. Esto confirma que los proveedores respondían desde el entorno de verificación, pero no equivale a una prueba autenticada de los endpoints FastAPI/web/móvil. Esa prueba de integración queda pendiente de MongoDB/JWT locales. Gemini no se probó porque no hay `GEMINI_API_KEY` configurada.
