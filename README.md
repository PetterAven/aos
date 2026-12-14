# Omnimex

Sistema de ventas multiplataforma para abarrotes y comercio general, basado en dos servicios independientes. Consulte [PROGRESO.md](./PROGRESO.md) para el estado y [AGENTS.md](./AGENTS.md) para los requisitos acordados.

## Estructura

- `backend-productos/`: API Node.js + Express, PostgreSQL, autenticación JWT y catálogo.
- `backend-ventas/`: API Python + FastAPI para usuarios, ventas, reportes e IA.
- `web/`: cliente React + Vite.
- `mobile/`: cliente React Native + Expo + TypeScript.
- `docs/`: documentación funcional, técnica y de despliegue.
- `database/`: esquema y catálogo inicial de PostgreSQL.

## Desarrollo local

1. Crear una base PostgreSQL en Supabase y definir `DATABASE_URL`, `PGSSLMODE=require`, `JWT_SECRET` (mínimo 32 caracteres) y `CORS_ORIGINS` en `backend-productos/.env`, basado en el `.env.example`.
2. Desde `backend-productos`, ejecutar `npm install` y **un solo comando** `npm run seed`. Este ejecuta `database/schema.sql` y carga el catálogo idempotente de 200 productos.
3. En `backend-productos`, ejecutar `npm start` o `npm run dev`. Swagger: `http://localhost:3001/docs`; pruebas: `npm test`. Health con BD: `http://localhost:3001/health`.
4. Desde `backend-ventas`, crear `.env` desde su `.env.example`, configurar `MONGODB_URI`, `MONGODB_DB`, el mismo `JWT_SECRET`, `PRODUCTS_SERVICE_URL=http://localhost:3001`, `GEMINI_API_KEY` (opcional) y `CORS_ORIGINS`. Instalar `pip install -r requirements.txt`, crear los tres usuarios locales con `python -m scripts.seed_users` y arrancar `uvicorn app.main:app --reload --port 8000`. Swagger: `http://localhost:8000/docs`; pruebas: `python -m pytest`; Health con BD: `http://localhost:8000/health`.
5. En `web`, definir `VITE_PRODUCTS_API_URL=http://localhost:3001` y `VITE_SALES_API_URL=http://localhost:8000` en `.env`; ejecutar `npm install`, `npm run dev` y `npm test`. La web intenta mostrar `/assets/logo.png` cuando el usuario aporte el archivo.
6. En `mobile`, definir `EXPO_PUBLIC_PRODUCTS_API_URL` y `EXPO_PUBLIC_SALES_API_URL` en `.env` con direcciones accesibles desde el dispositivo (no `localhost` en un teléfono); ejecutar `npm install`, `npx expo start` y `npm run typecheck`.
7. El endpoint de autenticación de productos delega en el login Mongo de backend-ventas mediante `AUTH_SERVICE_URL=http://localhost:8000/api/auth/login`. En backend-productos configurar además `AUTH_SERVICE_URL` para usar la misma cuenta y JWT compartido.

El script `scripts.seed_users` crea o actualiza `admin@omnimex.com`, `vendedor@omnimex.com` y `consultor@omnimex.com`, uno por rol. Solicita contraseñas sin mostrarlas o acepta `OMNIMEX_ADMIN_PASSWORD`, `OMNIMEX_VENDEDOR_PASSWORD` y `OMNIMEX_CONSULTOR_PASSWORD` como variables temporales del proceso; solo se guarda el hash. Carga la configuración de `backend-ventas/.env`.

## Demostración de control de stock (F1)

1. Verificar los dos health checks: `Invoke-RestMethod http://localhost:3001/health` y `Invoke-RestMethod http://localhost:8000/health`; ambos deben devolver `status=ok` y `database=ok`.
2. Iniciar sesión y obtener JWT; consultar `GET http://localhost:3001/api/products?limit=1` y registrar ID/stock inicial.
3. Crear una venta con cantidad disponible y comprobar que el stock baja exactamente en esa cantidad y se crea un documento en Mongo.
4. Repetir solicitando más del stock restante; esperar HTTP 409, stock sin cambio y sin venta nueva. Probar un ID inexistente; esperar HTTP 404, sin descuento ni venta.
5. La compensación cuando Mongo falla está cubierta por `test_sale_compensates_stock_when_mongo_insert_fails`; para una demostración con nube real hace falta instrumentar/interrumpir Mongo después del descuento y verificar la reposición.

El endpoint interno de productos usa transacción SQL para todas las líneas. Si el insert de Mongo falla, FastAPI restaura stock con JWT de servicio acotado y responde indicando la compensación; si falla, informa que requiere conciliación manual.

## URLs de despliegue

Preparación: Render usa `render.yaml` y `backend-productos/Dockerfile`; Railway usa `railway.json` y `backend-ventas/Dockerfile`; Vercel usa `web/vercel.json`. Los dominios publicados se completan tras crear los servicios; no se inventan URLs ni credenciales. Consulte [docs/guia-despliegue.md](./docs/guia-despliegue.md) para los valores a configurar.

## Navegación y diseño Omnimex

- Web: consola con barra lateral y rutas hash (`#/dashboard`, `#/pos`, `#/catalog`, `#/inventory`, `#/sales`, `#/users`, `#/reports`, `#/assistant`, `#/services`, `#/help`) según rol.
- Punto de venta y catálogo comparten el catálogo real de productos; el ticket respeta stock y moneda seleccionada.
- Catálogo: búsqueda global por nombre/SKU, categoría, proveedor, rango de precio, stock bajo, orden y paginación.
- Login: validación local, mostrar/ocultar contraseña, foco visible y mensajes accesibles; no contiene credenciales demo reales.
- Identidad: logo SVG/PNG transparente con “GESTIÓN DE VENTAS MULTIPLATAFORMA”.
- Riesgo de sesión: el JWT se conserva en `localStorage` por el flujo actual; la producción debe migrarlo a una sesión HTTP-only o almacenamiento reforzado con refresh/expiración si se habilita.
- Health comercial: la web consulta `/health` de ambos backends cada minuto y permite reintento; muestra conectado, degradado o sin conexión.
- Navegación: las vistas principales usan rutas hash reales y muestran contenido condicionado por el rol activo.
- Datos semilla: 200 productos; precios plausibles por categoría y stock independiente de ventas históricas.

## Verificación registrada

- `backend-productos`: `npm test -- --runInBand` — 15 pruebas pasan.
- `backend-ventas`: `python -m pytest -q` — 22 pruebas pasan.
- `web`: `npm test -- --run` — 12 pruebas pasan; `npm run build` pasa.
- `mobile`: `npm run typecheck` pasa; `npx expo export --platform android` genera el bundle Android.
