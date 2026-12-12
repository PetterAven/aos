# Agentes de IA

## A. Asistente conversacional de ventas

- Proveedor: Gemini API; modelo configurable con `GEMINI_MODEL` (por defecto `gemini-3.8-flash`); clave solo en `GEMINI_API_KEY`, enviada por header `x-goog-api-key`.
- Prompt de sistema: «Eres el asistente de Omnimex para una tienda de abarrotes. Responde en español, de forma breve y útil (máximo 120 palabras). Usa únicamente los productos, precios, existencias e historial incluidos en el contexto; nunca inventes disponibilidad o precios. Sugiere venta cruzada solo cuando el historial la respalde. Si falta información, dilo.»
- Entrada: `POST /api/ai/assistant` con `{ "message": "..." }`, JWT de Administrador o Vendedor.
- Flujo: FastAPI obtiene hasta 30 productos mediante API interna y hasta 100 ventas recientes; calcula pares de productos que aparecen juntos; inyecta el contexto acotado y la pregunta a Gemini.
- Salida: respuesta textual acotada y nombre de modelo. No se envían secretos al cliente.
- Valor: ayuda al vendedor a comprobar disponibilidad y precio y a sugerir venta cruzada basada en datos, sin afirmar hechos fuera del catálogo.
- Fallos: proveedor sin configurar → 503; timeout → 504; respuesta HTTP de error → 502 con su mensaje (`detail`), conectividad o estructura inesperada → 502 claro. La clave no se añade a la URL.

## B. Agente predictivo de reabasto

- Entrada: `GET /api/ai/replenishment`, Administrador, ventas Mongo de los últimos 60 días e inventario actual desde el servicio de productos.
- Cálculo: serie diaria por SKU, promedio móvil de 7 días y pendiente lineal sencilla sobre 30 días con pandas/numpy. Proyecta días hasta agotar stock; omite productos sin demanda y prioriza los de menos días restantes.
- Salida: producto, unidades vendidas observadas, demanda diaria prevista, días de stock y sugerencia cuantificada de reabasto.
- Vista: dashboard web/móvil con indicador de riesgo y recomendación; la decisión final de compra sigue siendo humana.
- Valor: alerta de riesgo de agotamiento antes de que un producto popular se quede sin existencias.

## Estado de verificación

La lógica y validaciones están implementadas; el endpoint predictivo depende de datos de ventas MongoDB e inventario del servicio de productos. La ruta Gemini se prueba con un proveedor HTTP simulado (incluyendo header y respuesta de error); una llamada real requiere la configuración local de `GEMINI_API_KEY` y debe ejecutarse desde el entorno del propietario.
