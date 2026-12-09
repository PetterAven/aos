# Checklist de rúbrica — 15 rubros / 100 puntos

**Nota:** no se adjuntó una rúbrica oficial desglosada. Esta tabla propone 15 rubros y una distribución de 100 puntos a partir de los requisitos acordados en `AGENTS.md`; confirme los puntajes con la rúbrica del docente antes de entregar.

| # | Rubro propuesto | Puntos | Evidencia en el proyecto |
|---:|---|---:|---|
| 1 | Arquitectura SOA y separación de responsabilidades | 6 | `docs/arquitectura-soa.md`, `backend-productos/src/`, `backend-ventas/app/` |
| 2 | Comunicación HTTP, gateway lógico y JWT compartido | 8 | `backend-ventas/app/products_client.py`, `backend-productos/src/middleware/auth.js`, `.env.example` de backends |
| 3 | Persistencia PostgreSQL normalizada e integridad | 10 | `database/schema.sql`, `docs/modelo-relacional.md` |
| 4 | Seed de catálogo variado de al menos 200 productos | 8 | `backend-productos/scripts/seed.js`, `backend-productos/test/seed.test.js`, comando `npm run seed` |
| 5 | CRUD de productos, autenticación y permisos | 10 | `backend-productos/src/routes/`, `src/services/`, `src/repositories/`, `backend-productos/test/` |
| 6 | MongoDB: usuarios, roles, validación e integridad de ventas | 6 | `backend-ventas/app/repositories.py`, `app/routes/users.py`, `scripts/seed_users.py`, `docs/modelo-nosql.md` |
| 7 | Venta con descuento atómico y compensación | 8 | `backend-productos/src/repositories/product-repository.js`, `backend-ventas/app/routes/sales.py`, `backend-ventas/tests/test_api.py` |
| 8 | Reportes PDF/Excel con filtros, estilos y logo opcional | 7 | `backend-ventas/app/routes/reports.py`, `docs/pruebas-IEEE829.md`, `assets/logo.png` (pendiente de aportar) |
| 9 | APIs externas (cambio y clima) | 6 | `backend-ventas/app/routes/external.py`, clientes en `web/src/main.jsx` y `mobile/App.tsx`, `docs/apis-externas.md` |
| 10 | Asistente conversacional Gemini con contexto | 5 | `backend-ventas/app/routes/forecast.py`, `docs/agente-ia.md`, UI web/móvil |
| 11 | Agente predictivo de reabasto | 5 | `backend-ventas/app/routes/forecast.py`, UI de Administrador en web/móvil |
| 12 | Cliente web: flujos, permisos y experiencia responsive | 6 | `web/src/main.jsx`, `web/src/style.css`, `web/src/lib/access.test.js` |
| 13 | Cliente móvil Expo: flujos equivalentes y configuración | 6 | `mobile/App.tsx`, `mobile/app.json`, `mobile/.env.example` |
| 14 | Pruebas ejecutables y registro IEEE 829 | 5 | `backend-productos/test/`, `backend-ventas/tests/`, `web/src/lib/access.test.js`, `docs/pruebas-IEEE829.md` |
| 15 | Despliegue, seguridad, diagramas y defensa | 4 | `render.yaml`, `railway.json`, `web/vercel.json`, `.gitignore`, `docs/`, `README.md` |
|  | **Total** | **100** |  |

## Pendientes que afectan evidencia

- La base y los tres escenarios de venta deben validarse contra PostgreSQL/Mongo reales al configurar las credenciales locales.
- `assets/logo.png` debe ser proporcionado por el usuario para verificar su inclusión visual en reportes.
- Los dominios reales de Render, Railway/Vercel y la build de Expo requieren configuración de cuentas.
