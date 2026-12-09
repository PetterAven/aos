# Patrones y principios aplicados

## Repository

- **Archivo:** `backend-productos/src/repositories/product-repository.js`, `ProductRepository` comienza en línea 3; `changeStock` en línea 108.
- El repositorio encapsula consultas SQL y transacciones del catálogo. `ProductService` no construye SQL ni conoce los detalles del pool; el API se prueba con dependencias sustitutas.

## SOLID — inversión de dependencias (DIP)

- **Archivo:** `backend-productos/src/services/product-service.js`, clase `ProductService` y constructor que recibe `productRepository` en líneas 3–4; **composition root:** `backend-productos/src/server.js`, repositorio/servicio construidos e inyectados en líneas 23–24.
- `ProductService` usa la colaboración de repositorio recibida por constructor (contrato estructural de JavaScript) y no crea el pool/conexión. En las pruebas de API se inyectan dobles. No existe una interfaz TypeScript/Java formal.

## Saga / compensación

- **Archivo:** `backend-ventas/app/routes/sales.py`, `create_sale` en línea 29 y bloque de persistencia/compensación desde línea 95; cliente HTTP `ProductsClient` en `backend-ventas/app/products_client.py`, clase en línea 10 y `compensate_stock` en línea 91.
- Descuenta stock en el servicio PostgreSQL, persiste en Mongo y, ante error de persistencia confirmado, repone stock mediante un scope JWT de servicio. Los fallos de compensación se notifican explícitamente.

Las líneas se verificaron contra el código de esta entrega; si se edita, actualizar los números antes de la defensa.
