# Patrones y principios aplicados

## Repository

- **Archivo:** `backend-productos/src/repositories/product-repository.js`, `ProductRepository` comienza en línea 3 y `changeStock` en línea 108.
- El repositorio encapsula consultas SQL y transacciones del catálogo. `backend-productos/src/services/product-service.js` no construye SQL ni conoce los detalles del pool; el API puede probar el servicio con dependencias sustitutas.

## SOLID — inversión de dependencias (DIP)

- **Archivo:** `backend-productos/src/services/product-service.js`, clase/constructor `ProductService(productRepository)` en líneas 3–4; **composition root:** `backend-productos/src/server.js`, creación e inyección en líneas 23–24.
- El servicio de aplicación depende de una abstracción de colaboración inyectada y no crea por sí mismo el pool/conexión. En las pruebas de API se inyecta un doble de `ProductService`.

## Saga / compensación

- **Archivo:** `backend-ventas/app/routes/sales.py`, `create_sale` en línea 29 y bloque de persistencia/compensación desde línea 95; cliente HTTP `ProductsClient` en `backend-ventas/app/products_client.py` línea 10 y `compensate_stock` línea 91.
- Descuenta stock en el servicio PostgreSQL, persiste en Mongo y, ante error de persistencia confirmado, repone stock mediante un scope JWT de servicio. Los fallos de compensación se notifican explícitamente.

Las líneas se verificaron contra el código de esta entrega; si se edita, actualizar los números antes de la defensa.
