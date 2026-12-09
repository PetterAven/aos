# Guía de despliegue

## 1. Configurar PostgreSQL en Supabase

1. Crear un proyecto PostgreSQL y copiar su connection string únicamente a `backend-productos/.env` o al panel privado del proveedor.
2. Ejecutar `database/schema.sql` en SQL Editor de Supabase o localmente con `psql`.
3. En PowerShell desde la raíz, con `DATABASE_URL` ya configurada en el entorno: `psql "$env:DATABASE_URL" -f .\database\schema.sql`.
4. Desde `backend-productos`: `npm run seed`; verificar mensaje `Seed completado: 200 productos...`.

## 2. Configurar MongoDB Atlas

1. Crear un cluster, database `omnimex` y usuario de base de datos.
2. Restringir Network Access a las IP necesarias y añadir conexión TLS.
3. Guardar la URI Atlas en `backend-ventas/.env` y en la variable privada `MONGODB_URI` del servicio Railway.
4. Desde `backend-ventas`, con dependencias instaladas y `.env` preparado, ejecutar `python -m scripts.create_admin` y crear el primer Administrador de forma interactiva.

## 3. Variables compartidas y secrets

Generar un secreto con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` y cargar el mismo valor, sin espacios, en `JWT_SECRET` de ambos backends. Nunca incluirlo en código, commits, tickets o frontend. Configurar `JWT_ISSUER=omnimex`. Las claves se cargan localmente desde `.env`; copiar primero cada `.env.example`.

## 4. Render — backend-productos

1. Conectar el repositorio en Render y usar el Blueprint `render.yaml` o crear un Web Service con `backend-productos/Dockerfile`.
2. Definir `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS` y `AUTH_USERS_JSON` como secrets/variables en Render. `PGSSLMODE=require`, `JWT_ISSUER=omnimex` y el puerto son manejados por el servicio.
3. Comprobar `https://<host-render>/health` y `/docs`.

## 5. Railway — backend-ventas

1. Crear un servicio Railway desde el repositorio usando `railway.json` (Dockerfile `backend-ventas/Dockerfile`).
2. Añadir variables privadas: `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET`, `PRODUCTS_SERVICE_URL` (URL Render), `CORS_ORIGINS` (URL Vercel y origins Expo requeridos), `GEMINI_API_KEY` y opcionalmente `GEMINI_MODEL`.
3. Revisar health check `/health` y Swagger en `/docs`.
4. Railway debe ser un proveedor distinto a Render. Si el nivel disponible deja de ser gratuito, el mismo Dockerfile puede desplegarse en Koyeb o Google Cloud Run.

## 6. Vercel — web

1. Importar el repositorio con Root Directory `web`; Vercel ejecuta `npm run build` y publica `dist` mediante `web/vercel.json`.
2. Definir variables públicas `VITE_PRODUCTS_API_URL` (Render) y `VITE_SALES_API_URL` (Railway). Son URLs, nunca secretos.
3. Añadir ambos origins en `CORS_ORIGINS` de los backends.
4. Copiar el logotipo proporcionado a `web/public/assets/logo.png` para mostrarlo en UI.

## 7. Expo — móvil

1. Desde `mobile`, instalar dependencias y ejecutar `npx expo start`.
2. Configurar `EXPO_PUBLIC_PRODUCTS_API_URL` y `EXPO_PUBLIC_SALES_API_URL` con endpoints accesibles desde dispositivo/emulador; `localhost` del dispositivo no es el PC.
3. Incorporar el origin Expo requerido a CORS. Para distribución, configurar EAS Build por separado; no se incluyen certificados de firma.

## 8. Ejecución local

En Windows PowerShell:

```powershell
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m scripts.create_admin
uvicorn app.main:app --reload
```

En cada carpeta Node:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Antes de arrancar la API de productos, definir `DATABASE_URL`/`JWT_SECRET` y correr esquema + seed. Antes de registrar ventas, ambos servicios deben estar accesibles, Mongo debe estar configurado y `PRODUCTS_SERVICE_URL` debe apuntar al backend de productos.
