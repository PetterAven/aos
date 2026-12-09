# Omnimex

Sistema de ventas para una tienda de abarrotes y comercio general. El monorepo se construye por fases; consulta [PROGRESO.md](./PROGRESO.md) para el estado y [AGENTS.md](./AGENTS.md) para los requisitos acordados.

## Estructura

- `backend-productos/`: API Node.js + Express, PostgreSQL, autenticación JWT y catálogo.
- `backend-ventas/`: API Python + FastAPI (fase 2).
- `web/`: cliente React + Vite (fase 4).
- `mobile/`: cliente React Native + Expo + TypeScript (fase 5).
- `docs/`: documentación (fase 6).
- `database/`: esquema y catálogo inicial de PostgreSQL.

## Desarrollo local

1. Crear una base PostgreSQL en Supabase y configurar `backend-productos/.env` usando su `.env.example`. No compartir ni subir secretos.
2. Ejecutar el esquema en SQL Editor de Supabase o, desde PowerShell con `DATABASE_URL` definida en el entorno: `psql $env:DATABASE_URL -f .\database\schema.sql`.
3. Desde `backend-productos`: `npm install`, `npm run seed`, `npm run dev`. Swagger: `http://localhost:3001/docs`; pruebas: `npm test`.
4. Desde `backend-ventas`: crear `.env`, configurar Atlas/JWT/URL del servicio Node, instalar `pip install -r requirements.txt`, crear Admin con `python -m scripts.create_admin` y arrancar `uvicorn app.main:app --reload`. Swagger: `http://localhost:8000/docs`; pruebas: `python -m pytest`.
5. Desde `web`: `npm install`, copiar el logo a `public/assets/logo.png` y ejecutar `npm run dev`; pruebas: `npm test`.
6. Desde `mobile`: `npm install`, definir sus URLs `EXPO_PUBLIC_*` y ejecutar `npx expo start`.

El endpoint de login de productos delega en el login Mongo de backend-ventas cuando `AUTH_SERVICE_URL` está configurado. En una instalación aislada también acepta usuarios de prueba en `AUTH_USERS_JSON` (email, hash bcrypt y rol) o una cuenta bootstrap (`AUTH_BOOTSTRAP_EMAIL`, `AUTH_BOOTSTRAP_PASSWORD_HASH`, `AUTH_BOOTSTRAP_ROLE`). No se incluyen contraseñas de demostración ni hashes de ejemplo.

## Demostración de control de stock (F1)

1. Iniciar sesión en `backend-ventas` y copiar el `access_token`.
2. Consultar `GET http://localhost:3001/api/products?limit=1` con Bearer token; anotar el `id` y `stock` real devuelto.
3. Enviar `POST http://localhost:8000/api/sales` con `{"items":[{"producto_id":"<id-real>","cantidad":<stock-real+1>}]}`.
4. Esperar HTTP 409 con mensaje `Stock insuficiente; no se creó la venta.` y confirmar que stock no cambia y Mongo no recibe venta. Luego probar una cantidad disponible; revisar el documento y el stock descontado.

El endpoint interno de productos usa transacción SQL para todas las líneas. Si el insert de Mongo falla, FastAPI restaura stock con JWT de servicio acotado y responde indicando la compensación; si falla, informa que requiere conciliación manual.

## URLs de despliegue

Pendientes: Render, Railway/alternativa y Vercel se completan después de configurar las cuentas. Ninguna URL o credencial de despliegue se inventa.
