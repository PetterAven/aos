# Arquitectura SOA de Omnimex

## Diagrama de despliegue y comunicación

```mermaid
flowchart LR
  W[Cliente web React + Vite<br/>Vercel] -->|HTTPS + JWT| P[API Productos<br/>Node.js + Express<br/>Render]
  M[App móvil Expo + TypeScript] -->|HTTPS + JWT| P
  W -->|HTTPS + JWT| S[API Ventas<br/>Python + FastAPI<br/>Railway]
  M -->|HTTPS + JWT| S
  P -->|SQL| PG[(PostgreSQL<br/>Supabase)]
  S -->|MongoDB driver| MG[(MongoDB Atlas)]
  S -->|HTTP + JWT servicio| P
  S -->|REST, Gemini Flash| AI[Gemini API]
  S -->|REST| FX[Frankfurter API<br/>tipo de cambio]
  S -->|REST sin API key| WX[Open-Meteo<br/>clima]
```

## Límites de servicio

- **backend-productos** es dueño del catálogo, categorías y proveedores. Su endpoint de autenticación delega en backend-ventas cuando `AUTH_SERVICE_URL` está configurado; conserva un modo bootstrap solo para desarrollo F1 aislado. Implementa escritura SQL, validación de stock transaccional y verificación JWT.
- **backend-ventas** es dueño de usuarios/roles y documentos de ventas; autoriza operaciones según claims JWT y coordina la saga de inventario entre MongoDB y PostgreSQL.
- Web y móvil son clientes independientes y consumen las mismas APIs, no se conectan directamente a las bases de datos.
- El JWT HS256 usa el mismo `JWT_SECRET` y emisor `omnimex` en ambos backends. La API de productos valida el JWT de usuario y acepta tokens de servicio de corta duración con scopes solo en sus rutas internas de inventario.
- Los dos servicios tienen despliegues separados: Render y Railway (Koyeb o Cloud Run si Railway no está disponible). PostgreSQL y MongoDB son servicios cloud independientes.

## Flujo de venta

1. FastAPI valida JWT, rol y existencia del vendedor en MongoDB.
2. FastAPI obtiene nombre/precio de cada producto por HTTP con el JWT de usuario.
3. Envía un token JWT de servicio limitado a `inventory:decrement` al endpoint interno de productos. PostgreSQL descuenta todas las líneas en una transacción.
4. FastAPI guarda la venta en MongoDB.
5. Si MongoDB falla y confirma que no existe el documento, FastAPI solicita una compensación con el scope `inventory:compensate`. Si falla la compensación, responde un error explícito para conciliación manual.

Este flujo es una saga con compensación, no una transacción distribuida. Su implementación está en `backend-ventas/app/routes/sales.py`, `backend-ventas/app/products_client.py` y `backend-productos/src/repositories/product-repository.js`.
