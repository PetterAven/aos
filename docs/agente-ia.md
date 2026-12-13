# Agentes de IA

## A. Asistente conversacional de ventas

- Proveedores y modelos: Groq API como proveedor principal (modelo configurable con `GROQ_MODEL`, por defecto `llama-3.1-8b-instant`; clave en `GROQ_API_KEY`, header `Authorization: Bearer`); Gemini API como respaldo (modelo configurable con `GEMINI_MODEL`, por defecto `gemini-3.8-flash`; clave en `GEMINI_API_KEY`, header `x-goog-api-key`).
- Resiliencia y fallback: si Groq falla o excede el timeout de 15s, se reintenta con Gemini. Si ambos proveedores fallan o exceden el tiempo, el sistema devuelve automáticamente una respuesta de respaldo con los productos reales del catálogo de PostgreSQL (nombre, precio, stock) y el aviso *"El asistente IA tardó demasiado; te muestro los datos del catálogo"*. Nunca se queda sin responder.
- Prompt de sistema: «Eres el asistente de Omnimex para una tienda de abarrotes. Responde en español, de forma breve y útil (máximo 120 palabras). Usa únicamente los productos, precios, existencias e historial incluidos en el contexto; nunca inventes disponibilidad o precios. Sugiere venta cruzada solo cuando el historial la respalde. Si falta información, dilo.»
- Entrada: `POST /api/ai/assistant` con `{ "message": "..." }`, JWT de Administrador o Vendedor.
- Flujo: búsqueda semántica/por términos en el catálogo de PostgreSQL (hasta los 10 productos más relevantes según la pregunta), análisis de historial de ventas conjuntas, y envío del contexto acotado al proveedor de IA activo.
- Salida: respuesta textual acotada, nombre del proveedor/modelo que respondió (`model`), y opcionalmente datos del catálogo en fallback.
- Valor: ayuda al vendedor a comprobar disponibilidad y precio en lenguaje natural y sugerir venta cruzada basada en datos reales, con alta disponibilidad garantizada por doble proveedor y fallback automático al catálogo.

## B. Agente predictivo de reabasto

- Entrada: `GET /api/ai/replenishment`, Administrador, ventas Mongo de los últimos 60 días e inventario actual desde el servicio de productos.
- Cálculo: serie diaria por SKU, promedio móvil de 7 días y pendiente lineal sencilla sobre 30 días con pandas/numpy. Proyecta días hasta agotar stock; omite productos sin demanda y prioriza los de menos días restantes.
- Salida: producto, unidades vendidas observadas, demanda diaria prevista, días de stock y sugerencia cuantificada de reabasto.
- Vista: dashboard web/móvil con indicador de riesgo y recomendación; la decisión final de compra sigue siendo humana.
- Valor: alerta de riesgo de agotamiento antes de que un producto popular se quede sin existencias.

## Estado de verificación

La lógica y validaciones están implementadas; el endpoint predictivo depende de datos de ventas MongoDB e inventario del servicio de productos. La ruta Gemini se prueba con un proveedor HTTP simulado (incluyendo header y respuesta de error); una llamada real requiere la configuración local de `GEMINI_API_KEY` y debe ejecutarse desde el entorno del propietario.
