# Plan y registro de pruebas — IEEE 829

## Identificación

- Sistema: Omnimex, APIs Express/FastAPI, cliente React/Vite y app Expo.
- Ambiente registrado: Windows; Node/npm y Python 3.13. Suites unitarias con dobles/fakes; además, las pruebas E2E indicadas abajo se ejecutaron contra PostgreSQL, MongoDB y los dos servicios locales.
- Criterio general: **Pasa** si status HTTP, respuesta y side effects corresponden al resultado esperado; **Falla** ante cualquier discrepancia.
- Alcance: las suites automatizadas son reproducibles localmente. Los escenarios de venta especifican si se ejecutaron con servicios reales o simulados.

## Casos y resultados

| ID | Objetivo / elementos a probar | Entradas | Resultado esperado | Resultado real | Pasa/falla |
|---|---|---|---|---|---|
| BP-HEALTH-01 | PostgreSQL disponible en health | `GET /health`; probe de BD resuelve | HTTP 200 y `database=ok` | Aserción Jest pasa usando health check inyectado | Pasa |
| BP-HEALTH-02 | PostgreSQL fuera de servicio | `GET /health`; probe lanza error | HTTP 503 y `database=unavailable` | Aserción Jest pasa; error registrado en log | Pasa |
| BP-AUTH-01 | Login JWT y token | Email/contraseña de fixture | HTTP 200, Bearer token | Jest valida la llamada y respuesta del servicio simulado | Pasa |
| BP-AUTH-02 | Acceso sin token | `GET /api/products` sin Authorization | HTTP 401 | Jest valida 401 | Pasa |
| BP-PROD-01 | Lectura autenticada de catálogo | JWT válido y producto stub | HTTP 200 con datos | Jest valida respuesta de catálogo | Pasa |
| BP-STOCK-01 | Cantidad positiva | Descuento con cantidad 0 | HTTP 400; no llama a BD | Jest valida 400 | Pasa |
| BP-ROLE-01 | Permisos CRUD | Vendedor intenta crear producto | HTTP 403 | Jest valida 403 | Pasa |
| BP-STOCK-02 | Transacción multiartículo | Primera línea con stock; segunda sin stock | HTTP 409, rollback y nada confirmado | Jest verifica `ROLLBACK`, ausencia de `COMMIT` | Pasa |
| BP-SEED-01 | Cantidad/variedad de catálogo y SKU | Seed ejecutado y consulta de conteo | 200 productos con SKU único, incluidos Laptop, Mouse, Teclado, Monitor y Audífonos | Conteo verificado en PostgreSQL: 200; el seed conserva stock existente al hacer upsert | Pasa |
| BV-HEALTH-01 | MongoDB ausente | `GET /health` sin BD | HTTP 503 y `database=unavailable` | Pytest pasa | Pasa |
| BV-HEALTH-02 | MongoDB responde ping | `GET /health`; fake responde `{ok:1}` | HTTP 200 y `database=ok` | Pytest pasa con fake async | Pasa |
| BV-HEALTH-03 | MongoDB falla ping | `GET /health`; fake lanza error | HTTP 503 y `database=unavailable` | Pytest pasa; error queda registrado | Pasa |
| BV-AUTH-01 | Validación de login | Email malformado | HTTP 422 | Pytest pasa | Pasa |
| BV-AUTH-02 | Login real por rol | Administrador, Vendedor y Consultor con cuentas migradas | HTTP 200, rol esperado y JWT | POST real a `/api/auth/login` en `:8000`: 200 en los tres roles | Pasa |
| BV-STOCK-01 | Rechazo de cantidad no positiva | Venta con cantidad 0 | HTTP 422; no consulta stock | Pytest pasa | Pasa |
| BV-ROLE-01 | Rol para pronóstico | JWT Consultor a `/api/ai/replenishment` | HTTP 403 | Pytest pasa | Pasa |
| BV-SALE-01 | Venta válida real | Vendedor de Mongo, Laptop existente, cantidad 1 | HTTP 201, Mongo persiste venta y stock baja exactamente 1 | E2E real: HTTP 201; stock 15→14; venta encontrada en Mongo | Pasa |
| BV-SALE-02 | Stock insuficiente real | Laptop existente, cantidad superior al stock restante | HTTP 409; stock intacto y sin venta | E2E real: HTTP 409; stock permaneció en 14 | Pasa |
| BV-SALE-03 | Producto inexistente real | UUID válido sin producto | HTTP 404; sin descuento ni venta | E2E real: HTTP 404, «Uno de los productos no existe.» | Pasa |
| BV-SALE-04 | Compensación Mongo ante fallo de persistencia | Insert simulado falla tras descuento | Stock restaurado; HTTP 503 explícito | Pytest verifica que se llama la reposición y devuelve 503; fallo de Mongo simulado, no inducido en la BD real | Pasa (simulada) |
| BV-REPORT-01 | Exportación PDF | Reporte de fixture | Firma PDF y respuesta válida | Pytest valida encabezado PDF | Pasa |
| BV-REPORT-02 | Exportación Excel | Reporte de fixture | Workbook válido | Pytest valida bytes XLSX | Pasa |
| WEB-ACCESS-01 | Reglas de presentación por rol | Roles Admin/Vendedor/Consultor | Acciones según rol | Vitest valida helpers; no inicia navegador ni APIs | Pasa |
| WEB-FMT-01 | Formato de moneda y tasa ausente | MXN/USD/EUR y valor vacío | Formato regional; no inventa tasa | Vitest valida helpers | Pasa |
| WEB-CATALOG-01 | Filtros ampliados del catálogo | Categoría, proveedor y rango de precio | Solo devuelve coincidencias con los filtros | Vitest pasa; 3 casos de catálogo | Pasa |
| WEB-NAV-01 | Navegación por hash y permisos | Rutas users/assistant/reports con distintos roles | Bloquea vistas administrativas al Consultor y permite reportes | Vitest pasa; 3 casos de navegación | Pasa |
| WEB-HEALTH-01 | Resumen de salud de ambos backends | Conectado/conectado, conectado/desconectado | Conectado o desconectado según disponibilidad real | Vitest pasa | Pasa |
| WEB-FMT-02 | Zona horaria y umbral de stock | Venta UTC, stocks 10 y 11 | Fecha es-MX; 10 bajo y 11 alto | Vitest pasa | Pasa |
| WEB-IA-01 | Limpieza segura de Markdown | Texto con asteriscos y negritas | Sin sintaxis cruda ni asteriscos visibles | Vitest pasa | Pasa |

## Ejecución real registrada

| Comando | Resultado observado |
|---|---|
| `backend-productos: npm test` | **3 suites, 16 pruebas pasaron** |
| `backend-ventas: python -m pytest` | **22 pasaron**, 14 warnings de deprecación de dependencias |
| `backend-ventas: python -m compileall -q app tests scripts` | Pasó |
| `web: npm test` | **5 suites, 16 pruebas pasaron** |
| `web: npm run build` | Pasó; ningún chunk excedió 500 kB. Mayor chunk: `jspdf.es.min-DL79mY-b.js` 390.51 kB |
| `mobile: npm run typecheck` | Pasó con `tsc --noEmit` |
| `mobile: npx expo export --platform android` | Pasó; Metro generó el bundle Android |
| `GET http://127.0.0.1:3001/health` | HTTP 200; PostgreSQL conectado |
| `GET http://127.0.0.1:8000/health` | HTTP 200; MongoDB conectado |
| `POST http://127.0.0.1:8000/api/auth/login` | HTTP 200 para Administrador, Vendedor y Consultor; cada respuesta incluye JWT |
| Migración de cuentas de prueba | Cero cuentas con dominio reservado; las tres cuentas canónicas existen y las ventas asociadas al Vendedor se conservaron |
| Venta real contra productos + ventas en `:8002` | Venta válida HTTP 201, stock 15→14 y documento persistido; insuficiente HTTP 409 con stock intacto; producto inexistente HTTP 404 |

## Pendiente de prueba real

- El backend de ventas se reinició en `:8000`; las tres cuentas autenticaron correctamente. El cliente web/móvil usa `SALES_API` desde `VITE_SALES_API_URL` / `EXPO_PUBLIC_SALES_API_URL` y llama a `/api/auth/login`.
- Las cuentas antiguas se migraron a las direcciones `@omnimex.com` preservando el `_id` del vendedor, porque MongoDB contiene ventas referenciadas a esa identidad.
- La compensación tras fallo al guardar en Mongo se valida mediante prueba automatizada con un fallo simulado; no se provocó una caída de Mongo real.
- No se verificó el flujo completo de login/descargas desde navegador y dispositivo móvil. Los errores FastAPI con `detail` en forma de arreglo sí se cubren con prueba del formateador web y typecheck móvil.
- No se verificó la llamada real a Gemini; el asistente se probó con mocks.
- La instalación npm notificó advisories en dependencias de Expo y Node; `npm audit --omit=dev` en mobile reportó 39 (33 moderate, 5 high, 1 critical). La corrección automática forzada requeriría saltar a Expo 58, fuera de esta corrección puntual; no se ejecutó.
