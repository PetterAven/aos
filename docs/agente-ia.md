# Agentes de IA

## A. Asistente conversacional de ventas

- Proveedor: Gemini API; modelo configurable con `GEMINI_MODEL` (por defecto `gemini-2.0-flash`); clave solo en `GEMINI_API_KEY`.
- Prompt de sistema: «Eres el asistente de Omnimex para una tienda de abarrotes. Responde en español, de forma breve y útil (máximo 120 palabras). Usa únicamente los productos, precios, existencias e historial incluidos en el contexto; nunca inventes disponibilidad o precios. Sugiere venta cruzada solo cuando el historial la respalde. Si falta información, dilo.»
- Entrada: `POST /api/ai/assistant` con `{ "message": "..." }`, JWT de Administrador o Vendedor.
- Flujo: FastAPI obtiene hasta 30 productos mediante API interna y hasta 100 ventas recientes; calcula pares de productos que aparecen juntos; inyecta el contexto acotado y la pregunta a Gemini.
- Salida: respuesta textual acotada y nombre de modelo. No se envían secretos al cliente.
- Valor: ayuda al vendedor a comprobar disponibilidad y precio y a sugerir venta cruzada basada en datos, sin afirmar hechos fuera del catálogo.
- Fallos: proveedor sin configurar → 503; timeout → 504; error o estructura inesperada → 502.

## B. Agente predictivo de reabasto

- Entrada: `GET /api/ai/replenishment`, Administrador, ventas Mongo de los últimos 60 días e inventario actual desde el servicio de productos.
- Cálculo: serie diaria por SKU, promedio móvil de 7 días y pendiente lineal sencilla sobre 30 días con pandas/numpy. Proyecta días hasta agotar stock; omite productos sin demanda y prioriza los de menos días restantes.
- Salida: producto, unidades vendidas observadas, demanda diaria prevista, días de stock y sugerencia cuantificada de reabasto.
- Vista: dashboard web/móvil con indicador de riesgo y recomendación; la decisión final de compra sigue siendo humana.
- Valor: alerta de riesgo de agotamiento antes de que un producto popular se quede sin existencias.

## Estado de verificación

La lógica y validaciones están implementadas; el endpoint predictivo depende de datos de ventas MongoDB e inventario del servicio de productos. No se verificó contra datos reales en esta revisión porque no hay conexiones configuradas. La llamada de Gemini requiere `GEMINI_API_KEY`; sin ella el backend devuelve HTTP 503 explícito.
