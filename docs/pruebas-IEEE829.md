# Plan y registro de pruebas — IEEE 829

## Identificación

- Sistema: Omnimex, APIs Express/FastAPI, cliente React/Vite y app Expo.
- Ambiente registrado: Windows; Node/npm instalados; Python 3.13; dobles/fakes para las dependencias de persistencia en pruebas unitarias. No se conectó a Supabase ni Atlas.
- Criterio general: **Pasa** si status HTTP, respuesta y side effects corresponden al resultado esperado; **Falla** ante cualquier discrepancia.
- Alcance: las suites automatizadas son reproducibles localmente; los escenarios de venta prueban la coordinación usando servicios simulados, no son pruebas E2E contra bases de datos reales.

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
| BP-SEED-01 | Cantidad/variedad de catálogo y SKU | Datos estáticos del seed | >=200 productos con nombres y SKU únicos | Jest valida 200 SKU únicos; conteo: 200 nombres únicos, 20 categorías | Pasa |
| BV-HEALTH-01 | MongoDB ausente | `GET /health` sin BD | HTTP 503 y `database=unavailable` | Pytest pasa | Pasa |
| BV-HEALTH-02 | MongoDB responde ping | `GET /health`; fake responde `{ok:1}` | HTTP 200 y `database=ok` | Pytest pasa con fake async | Pasa |
| BV-HEALTH-03 | MongoDB falla ping | `GET /health`; fake lanza error | HTTP 503 y `database=unavailable` | Pytest pasa; error queda registrado | Pasa |
| BV-AUTH-01 | Validación de login | Email malformado | HTTP 422 | Pytest pasa | Pasa |
| BV-STOCK-01 | Rechazo de cantidad no positiva | Venta con cantidad 0 | HTTP 422; no consulta stock | Pytest pasa | Pasa |
| BV-ROLE-01 | Rol para pronóstico | JWT Consultor a `/api/ai/replenishment` | HTTP 403 | Pytest pasa | Pasa |
| BV-SALE-01 | Venta válida (lógica de saga) | Vendedor válido, producto simulado, cantidad 2 | HTTP 201, total calculado, descuento y venta persistida | Pytest valida total, items snapshot y llamada de descuento; fakes | Pasa |
| BV-SALE-02 | Stock insuficiente | API de productos simulada devuelve 409 | Venta no persiste; HTTP 409 | Pytest valida 409, no documento y sin compensación innecesaria; fakes | Pasa |
| BV-SALE-03 | Producto inexistente | Consulta producto simulada devuelve 404 | HTTP 404; sin descuento ni venta | Pytest valida 404 y ningún side effect; fakes | Pasa |
| BV-SALE-04 | Compensación Mongo | Insert de venta simulado falla tras descuento | Stock restaurado; HTTP 503 explícito | Pytest valida inventario compensado y respuesta; fakes | Pasa |
| BV-REPORT-01 | Exportación PDF | Reporte de fixture | Firma PDF y respuesta válida | Pytest valida encabezado PDF | Pasa |
| BV-REPORT-02 | Exportación Excel | Reporte de fixture | Workbook válido | Pytest valida bytes XLSX | Pasa |
| WEB-ACCESS-01 | Reglas de presentación por rol | Roles Admin/Vendedor/Consultor | Acciones según rol | Vitest valida helpers; no inicia navegador ni APIs | Pasa |
| WEB-FMT-01 | Formato de moneda y tasa ausente | MXN/USD/EUR y valor vacío | Formato regional; no inventa tasa | Vitest valida helpers | Pasa |

## Ejecución real registrada

| Comando | Resultado observado |
|---|---|
| `backend-productos: npm test -- --runInBand` | **3 suites, 12 pruebas pasaron** |
| `backend-ventas: python -m pytest -q` | **12 pasaron**, warnings deprecación de dependencias |
| `backend-ventas: python -m compileall -q app tests scripts` | Pasó |
| `web: npm test` | **1 suite, 4 pruebas pasaron** |
| `web: npm run build` | Pasó; Vite generó `dist/` |
| `mobile: npm run typecheck` | Pasó con `tsc --noEmit` |
| `mobile: npx expo export --platform android` | Pasó; Metro generó bundle Android después de agregar `expo-asset` compatible con SDK 52 |

## Pendiente de prueba real

- No se ha ejecutado `npm run seed` contra PostgreSQL porque no hay `backend-productos/.env` ni `DATABASE_URL`; el conteo real de la BD queda pendiente.
- No se ha conectado MongoDB Atlas; las cuentas de prueba aún no se han insertado.
- Los tres resultados de venta válidos/stock insuficiente/producto inexistente y la compensación se probaron con dobles automatizados. La demostración E2E contra PostgreSQL + Mongo requiere credenciales/conectividad locales.
- La instancia que respondió en `localhost:8000/health` devolvió HTTP 503 con `database=unavailable`; `localhost:3001` no tenía servicio escuchando.
- No se probaron login real por rol, reportes con logo, Gemini ni APIs externas desde clientes porque faltan bases, clave Gemini, logo y servicios accesibles.
- La instalación npm notificó advisories en dependencias de Expo y Node; `npm audit --omit=dev` en mobile reportó 39 (33 moderate, 5 high, 1 critical). La corrección automática forzada requeriría saltar a Expo 58, fuera de esta corrección puntual; no se ejecutó.
