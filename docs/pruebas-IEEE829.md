# Plan y registro de pruebas — IEEE 829

## Identificación

- Sistema: Omnimex, APIs Node/Express y FastAPI, web React/Vite y app Expo.
- Ambiente: local, Node.js 22.20.0, Python 3.13.5, dobles de repositorio y Mongo simulado; requests HTTP a servicios externos se simulan o se prueban aparte.
- Criterio general: **Pasa** si el status HTTP, body, estado de stock y side effects corresponden al resultado esperado; **Falla** en cualquier discrepancia. Las pruebas unitarias no requieren credenciales cloud.

## Casos

| ID | Objetivo / elementos | Entradas | Resultado esperado | Resultado real | Pasa/falla |
|---|---|---|---|---|---|
| BP-AUTH-01 | Login JWT; AuthService/endpoint | Email y contraseña válidos de fixture | HTTP 200 y Bearer token | Aserción incluida en `backend-productos/test/app.test.js`; Jest no ejecutado (dependencias ausentes) | No verificado |
| BP-AUTH-02 | Rechazo de acceso sin token; middleware | GET `/api/products` sin Authorization | HTTP 401 | Aserción incluida en `backend-productos/test/app.test.js`; Jest no ejecutado | No verificado |
| BP-PROD-01 | Lectura del catálogo autenticada | JWT y stub de catálogo | HTTP 200 con productos | Aserción incluida en `backend-productos/test/app.test.js`; Jest no ejecutado | No verificado |
| BP-STOCK-01 | Validar cantidad positiva | decrement con cantidad 0 | HTTP 400, DB no invocada | Aserción incluida en `backend-productos/test/app.test.js`; Jest no ejecutado | No verificado |
| BP-ROLE-01 | Permisos de escritura por rol | Vendedor crea producto | HTTP 403 | Aserción incluida en `backend-productos/test/app.test.js`; Jest no ejecutado | No verificado |
| BP-STOCK-02 | Transacción stock multi-item | Primera línea válida, segunda sin stock | HTTP 409, `ROLLBACK`, ningún descuento confirmado | Aserciones incluidas en `backend-productos/test/product-repository.test.js`; Jest no ejecutado | No verificado |
| BP-SEED-01 | Catálogo inicial variado | Datos estáticos del seed | >=200 nombres distintos y categorizados | Aserciones incluidas en `backend-productos/test/seed.test.js`; Jest no ejecutado | No verificado |
| BV-HEALTH-01 | Disponibilidad API ventas | GET `/health` | HTTP 200 | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-AUTH-01 | Validación de formato login | Email inválido | HTTP 422 | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-STOCK-01 | Cantidad de venta positiva | Venta con cantidad 0 | HTTP 422, sin consulta de stock | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-ROLE-01 | Pronóstico limitado a Admin | JWT Consultor → `/api/ai/replenishment` | HTTP 403 | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-SALE-01 | Flujo feliz de venta | Vendedor válido, artículo existente | descuento + documento Mongo; total correcto | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-SALE-02 | Stock insuficiente | Descuento devuelve 409 | Venta no persiste; HTTP 409 | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-SALE-03 | Compensación Mongo | Falla insert después del descuento | stock restaurado; HTTP 503 explícito | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-REPORT-01 | Exportación PDF | Filtros de reporte y datos simulados | Respuesta PDF válida | Suite `python -m pytest -q`: 9 passed | Pasa |
| BV-REPORT-02 | Exportación Excel | Filtros de reporte y datos simulados | Respuesta XLSX válida | Suite `python -m pytest -q`: 9 passed | Pasa |
| WEB-ROLE-01 | Visibilidad de acciones por rol | Roles Admin/Vendedor/Consultor | CRUD, venta y reportes según permisos | 3 casos Vitest escritos; no ejecutados (dependencias npm ausentes) | No verificado |
| WEB-FMT-01 | Formato de moneda seguro | MXN/USD/EUR y valor vacío | Formato regional; conversión sin tasa no inventa importe | Caso Vitest escrito; no ejecutado | No verificado |

## Resultado de la ejecución

Resultado registrado localmente: `python -m pytest -q` produjo **9 passed, 5 warnings** en 14.49 s; `python -m compileall -q app tests` pasó. La sintaxis de archivos `.js` del backend Node pasó con `node --check`. Jest, Vitest, build Vite y typecheck móvil no se ejecutaron porque no hay `node_modules` y npm no pudo resolver el registro en el intento previo. No se han probado servicios cloud desplegados. Para demostrar la regla crítica con servicios reales: registrar producto/stock antes, cantidad solicitada, HTTP 409 por stock insuficiente y stock después sin modificación.
