# Guía de defensa oral

## Arquitectura SOA

Omnimex separa catálogo e inventario en Node/Express + PostgreSQL y usuarios/ventas en Python/FastAPI + MongoDB. Los clientes no acceden directamente a bases. Las APIs hablan por HTTP con JWT compartido. Archivos: `backend-productos/src/app.js`, `backend-ventas/app/main.py`, `docs/arquitectura-soa.md`.

1. **¿Por qué separar servicios?** Cada dominio tiene datos y responsabilidades claras; ventas coordina servicios y productos es dueño del inventario.
2. **¿Cómo se comunican?** REST sobre HTTPS con Bearer JWT; servicio de ventas consulta y descuenta stock por el API de productos.
3. **¿Por qué dos bases?** Producto y stock requieren restricciones/FK/transacciones SQL; ventas/usuarios usan documentos de Mongo.
4. **¿Es una transacción distribuida?** No, es una saga con compensación; si falla la persistencia se repone stock.
5. **¿Dónde se despliega?** Node en Render, FastAPI en Railway (o alternativa distinta), web en Vercel y BD en Supabase/Atlas.

## Backend de productos e inventario

`database/schema.sql`, `backend-productos/src/routes/product-routes.js`, `src/repositories/product-repository.js`.

1. **¿Cómo evitan stock negativo?** El `UPDATE` incluye `stock >= cantidad` y ocurre dentro de una transacción.
2. **¿Qué ocurre si falla una línea?** Se lanza error y se ejecuta `ROLLBACK` para todas las líneas previas.
3. **¿Cómo se detecta SKU duplicado?** Restricción UNIQUE en SQL y traducción de error PostgreSQL a HTTP 409.
4. **¿Qué hace Repository?** Centraliza SQL y separa persistencia de lógica de servicio.
5. **¿Qué datos se normalizaron?** Categorías y proveedores separados, enlazados con FK a productos.

## Backend de ventas, usuarios y roles

`backend-ventas/app/routes/users.py`, `routes/sales.py`, `repositories.py`, `products_client.py`.

1. **¿Dónde se guarda la contraseña?** Solo su hash bcrypt; el API nunca devuelve el hash.
2. **¿Cómo impiden duplicar emails?** Se normalizan a minúsculas y hay índice único Mongo.
3. **¿Por qué validar vendedor al registrar?** Se comprueba que exista y su rol sea Vendedor o Administrador.
4. **¿Se puede borrar un vendedor con ventas?** No; la aplicación busca ventas relacionadas y responde 409.
5. **¿Qué pasa cuando Mongo falla tras el descuento?** El servicio consulta si el documento se insertó; si no, compensa stock, y reporta errores de compensación.

## Web

`web/src/main.jsx`, `web/src/lib/access.js`, `web/src/style.css`.

1. **¿Cómo se inicia sesión?** El cliente manda email/contraseña a FastAPI y usa el JWT devuelto en cada API.
2. **¿El frontend es suficiente para proteger rutas?** No; los backends verifican JWT y rol en cada operación.
3. **¿Qué ocurre en error de API?** Se muestra el mensaje de error y el estado de carga.
4. **¿Cómo se convierte a USD/EUR?** Se consulta Frankfurter; sin tasa disponible, no se presenta una conversión inventada.
5. **¿Cómo se registra venta?** El cliente manda producto y cantidad; servidor vuelve a consultar precio, descuenta y persiste.

## Móvil

`mobile/App.tsx`, `mobile/app.json`, `mobile/.env.example`.

1. **¿Consume servicios distintos?** No, utiliza los mismos URLs de productos y ventas.
2. **¿Cómo mantiene roles equivalentes?** Oculta opciones según rol, pero las APIs son la autoridad final.
3. **¿Cómo se descargan reportes?** El móvil solicita PDF/XLSX autenticado y ofrece compartir el archivo local.
4. **¿Por qué localhost no sirve en un teléfono?** localhost apunta al dispositivo; Expo debe recibir una URL accesible de PC/red o cloud.
5. **¿Cómo demuestra stock insuficiente?** Seleccionar más unidades que stock y explicar el 409 sin venta ni descuento parcial.

## IA y servicios externos

`backend-ventas/app/routes/forecast.py`, `routes/external.py`, `docs/agente-ia.md`.

1. **¿Qué información recibe Gemini?** Contexto acotado de catálogo e historial, no credenciales; respuesta limitada en tokens.
2. **¿El pronóstico es una garantía?** No, es una sugerencia basada en promedio móvil/tendencia, revisada por el Administrador.
3. **¿Qué aporta el clima?** Un widget contextual con coordenadas proporcionadas por el usuario.
4. **¿Qué ocurre si proveedor está caído?** Timeout y códigos 502/504; no se ocultan errores ni se fabrican datos.
5. **¿Dónde se guardan las API keys?** Solo en variables privadas del backend, jamás en web/móvil.

## Defensa en vivo sugerida

1. Mostrar `GET /health`, Swagger `/docs`, login y JWT.
2. Mostrar catálogo y CRUD con un Administrador y denegación 403 para Vendedor/Consultor.
3. Crear venta válida; repetir con cantidad superior al stock y enseñar 409.
4. Explicar la prueba donde Mongo falla y el stock se compensa.
5. Mostrar diagrama, esquema SQL/Mongo, exportación PDF/XLSX, APIs externas y pantalla predictiva.
