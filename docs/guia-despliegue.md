# Guía de despliegue y ejecución local

No se incluyen dominios de despliegue, URIs de bases de datos, claves ni contraseñas. Los valores con `<...>` se sustituyen por los generados por cada proveedor; no se deben guardar en Git.

## 1. Supabase: PostgreSQL y catálogo

1. Cree un proyecto PostgreSQL en Supabase y copie su connection string de servidor (no la URL pública de la API).
2. En `backend-productos/.env`, configure `DATABASE_URL`, `PGSSLMODE=require`, `JWT_SECRET` y `CORS_ORIGINS` (valores abajo).
3. En PowerShell:

   ```powershell
   Set-Location .\backend-productos
   npm install
   npm run seed
   ```

   `npm run seed` aplica `database/schema.sql` y carga los 200 productos en una misma ejecución idempotente. Confirme el mensaje `Seed completado: 200 productos...`. Si `psql` está instalado, también puede comprobar `SELECT count(*) FROM productos;` desde SQL Editor de Supabase.

## 2. MongoDB Atlas: usuarios, roles y ventas

1. Cree un cluster y una base `omnimex`, un usuario de base de datos y una regla de Network Access restringida.
2. Configure `MONGODB_URI` y `MONGODB_DB=omnimex` en `backend-ventas/.env`.
3. Desde `backend-ventas`, con el entorno Python activo:

   ```powershell
   python -m scripts.seed_users
   ```

   El comando garantiza los roles Administrador, Vendedor y Consultor; crea o actualiza estas cuentas de prueba:
   `admin@omnimex.com`, `vendedor@omnimex.com`, `consultor@omnimex.com`.
   Solicita cada contraseña por consola (mínimo 10 caracteres), no la imprime ni la guarda en texto plano. Para automatizarlo, acepta `OMNIMEX_ADMIN_PASSWORD`, `OMNIMEX_VENDEDOR_PASSWORD` y `OMNIMEX_CONSULTOR_PASSWORD` como variables temporales del proceso. Carga automáticamente `backend-ventas/.env`; almacena solo hashes.

## 3. Variables locales y JWT compartido

Genere un secreto local aleatorio de al menos 32 caracteres y ponga **el mismo** `JWT_SECRET` en ambos backends. Por ejemplo, PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

No copie el resultado en esta guía ni en código. Configure `JWT_ISSUER=omnimex` en ambos servicios.

Valores locales orientativos para los cuatro `.env`:

| Carpeta | Variables |
|---|---|
| `backend-productos` | `DATABASE_URL=<connection-string-Supabase>`, `PGSSLMODE=require`, `JWT_SECRET=<secreto-local>`, `JWT_ISSUER=omnimex`, `PORT=3001`, `AUTH_SERVICE_URL=http://localhost:8000/api/auth/login`, `CORS_ORIGINS=http://localhost:5173,http://localhost:8081,http://localhost:19006` |
| `backend-ventas` | `MONGODB_URI=<connection-string-Atlas>`, `MONGODB_DB=omnimex`, `JWT_SECRET=<mismo-secreto>`, `JWT_ISSUER=omnimex`, `PRODUCTS_SERVICE_URL=http://localhost:3001`, `GEMINI_API_KEY=<clave-Gemini-opcional>`, `GEMINI_MODEL=gemini-2.0-flash`, `CORS_ORIGINS=http://localhost:5173,http://localhost:8081,http://localhost:19006` |
| `web` | `VITE_PRODUCTS_API_URL=http://localhost:3001`, `VITE_SALES_API_URL=http://localhost:8000` |
| `mobile` | `EXPO_PUBLIC_PRODUCTS_API_URL=<URL-accesible-desde-el-dispositivo>`, `EXPO_PUBLIC_SALES_API_URL=<URL-accesible-desde-el-dispositivo>` |

En un teléfono físico, use la IP local del equipo en la red (o los dominios HTTPS publicados), no `localhost`. Las variables `VITE_*` y `EXPO_PUBLIC_*` son públicas: no ponga secretos ahí.

## 4. Render: `backend-productos`

1. Conecte el repositorio y cree el servicio con el Blueprint `render.yaml`; el archivo selecciona `backend-productos/Dockerfile` y el health check `/health`.
2. Configure en el panel privado: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS` y `AUTH_USERS_JSON` (solo si se usa el modo de usuarios bootstrap). Valores no secretos: `PGSSLMODE=require`, `JWT_ISSUER=omnimex`; Render asigna `PORT`.
3. Cuando la API de ventas esté desplegada, actualice `AUTH_SERVICE_URL=https://<dominio-Railway>/api/auth/login` para compartir el login de Mongo.
4. Compruebe `https://<dominio-Render>/health` (debe incluir `database: ok`) y `https://<dominio-Render>/docs`.

## 5. Railway: `backend-ventas`

1. Cree un servicio desde el repositorio, usando `railway.json` y `backend-ventas/Dockerfile` (módulo ASGI `app.main:app`). Railway asigna `PORT`; el contenedor lo utiliza.
2. Configure en Railway: `MONGODB_URI`, `MONGODB_DB=omnimex`, el mismo `JWT_SECRET`, `JWT_ISSUER=omnimex`, `PRODUCTS_SERVICE_URL=https://<dominio-Render>`, `GEMINI_API_KEY` (si habilita Gemini), `GEMINI_MODEL=gemini-2.0-flash`, `CORS_ORIGINS` y `ASSETS_LOGO_PATH=/app/assets/logo.png`.
3. Para `CORS_ORIGINS`, escriba una lista separada por comas con el origen exacto de Vercel y cualquier dominio de Expo Web publicado. No agregue rutas ni barra final. La app móvil nativa no aplica CORS del navegador; las builds web de Expo sí requieren incluir su origin.
4. Tras publicar Railway, configure en Render `AUTH_SERVICE_URL=https://<dominio-Railway>/api/auth/login`.
5. Compruebe `https://<dominio-Railway>/health` (`database: ok`) y `/docs`. Si Railway no es opción, el mismo Dockerfile se puede desplegar en Koyeb o Google Cloud Run, que asignan `PORT`.

## 6. Vercel: `web`

1. Importe el repositorio, configure Root Directory `web`, Build Command `npm run build` y Output Directory `dist` (también definido en `web/vercel.json`).
2. Configure `VITE_PRODUCTS_API_URL=https://<dominio-Render>` y `VITE_SALES_API_URL=https://<dominio-Railway>`.
3. Añada el origin de Vercel, por ejemplo `https://<dominio-vercel>`, a `CORS_ORIGINS` de ambos backends y redepliegue.
4. Coloque el archivo PNG que proporciona el usuario en `web/public/assets/logo.png` para mostrarlo en la web. No se genera un logo ficticio.

## 7. Expo: aplicación móvil

1. Defina `EXPO_PUBLIC_PRODUCTS_API_URL` y `EXPO_PUBLIC_SALES_API_URL` en `mobile/.env` con las URLs HTTPS publicadas, o una IP de desarrollo alcanzable.
2. Ejecute `npm install` y `npx expo start`. Para validar tipos, `npm run typecheck`. Para distribuir, configure EAS y certificados por separado.

## 8. Arranque local de punta a punta (PowerShell)

Después de configurar los cuatro `.env` y crear las bases:

```powershell
# Terminal 1: esquema + seed (una vez) y API PostgreSQL
Set-Location .\backend-productos
npm install
npm run seed
npm start

# Terminal 2: API MongoDB (seed de usuarios/roles, una vez)
Set-Location .\backend-ventas
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m scripts.seed_users
uvicorn app.main:app --reload --port 8000

# Terminal 3: web
Set-Location .\web
npm install
npm run dev

# Terminal 4: Expo
Set-Location .\mobile
npm install
npx expo start
```

Pruebe las conexiones con `Invoke-RestMethod http://localhost:3001/health` y `Invoke-RestMethod http://localhost:8000/health`. Para `/health` responder `200`, cada backend debe poder consultar su base. Swagger queda en `/docs` de ambos backends.

## 9. URLs por desplegar

Render, Railway, Supabase, Atlas, Vercel, Gemini y EAS requieren cuentas/configuración del propietario. Los archivos de infraestructura están preparados, pero los hosts reales, claves, conexiones y builds móviles no pueden comprobarse sin esos accesos.
