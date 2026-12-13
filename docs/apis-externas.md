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
- Resiliencia: timeout de 5 s por intento; hasta 2 intentos a Frankfurter con una pausa de 200 ms. Si falla la red, vence el timeout, responde HTTP no exitoso o faltan tasas requeridas, consulta `https://open.er-api.com/v6/latest/{base}`. El segundo proveedor usa el mismo timeout y política de reintento; su respuesta `conversion_rates` se normaliza al formato de Omnimex y se multiplica por `amount`.
- Errores: solo si ambos proveedores fallan se devuelve HTTP 502 con un resumen de ambos fallos; no se fabrican valores ni se usa una tasa antigua. Cada respuesta incluye el proveedor que contestó. La UI presenta el error.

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

## IA conversacional — Groq API (Principal) y Gemini API (Respaldo)

- Groq API (Principal): consume `https://api.groq.com/openai/v1/chat/completions` con API compatible con OpenAI. La clave se recibe de `GROQ_API_KEY`, nunca desde el cliente, y se envía en el header `Authorization: Bearer`. Modelo por defecto: `llama-3.1-8b-instant` (configurable con `GROQ_MODEL`). Límite de salida: 300 tokens; timeout: 15 s.
- Gemini API (Respaldo): consume `https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent`. La clave se recibe de `GEMINI_API_KEY` y se envía en el header `x-goog-api-key`. Modelo por defecto: `gemini-3.8-flash` (configurable con `GEMINI_MODEL`). Timeout: 15 s.
- Fallback automático: Si Groq falla o excede el tiempo, se conmuta a Gemini. Si ambos proveedores fallan o exceden el timeout, se devuelve automáticamente una respuesta con productos reales de PostgreSQL y el aviso *"El asistente IA tardó demasiado; te muestro los datos del catálogo"*. Nunca se queda sin responder (HTTP 200). Consulte [agente-ia.md](./agente-ia.md).

## Verificación observada

El 2026-12-09 se consultaron directamente los endpoints públicos: Frankfurter respondió con fecha/tasas para MXN → USD/EUR y Open-Meteo devolvió temperatura, humedad, código de clima y velocidad del viento. El fallback/reintento de tipo de cambio se prueba en pytest con respuestas simuladas, no es una llamada E2E autenticada. Gemini requiere `GEMINI_API_KEY`; sus headers y errores se verifican con pruebas simuladas. No se usa la clave configurada para hacer llamadas externas desde este entorno.
