# Clases y paquetes del servidor

```mermaid
classDiagram
  class AuthService {
    +login(email, password)
  }
  class ProductRepository {
    +list(filters)
    +getById(id)
    +create(product)
    +update(id, product)
    +remove(id)
    +changeStock(items, direction)
  }
  class ProductService {
    +list(filters)
    +get(id)
    +create(product)
    +update(id, product)
    +remove(id)
    +changeStock(items, direction)
  }
  class ProductsClient {
    +get_product(id, user_token)
    +decrement_stock(items)
    +compensate_stock(items)
  }
  class UserRepository {
    +get_by_email(email)
    +create(document)
    +update(user_id, changes)
    +has_sales(user_id)
    +delete(user_id)
  }
  class SaleRepository {
    +create(document)
    +get_by_id(sale_id)
    +list(filters, limit)
  }
  ProductService --> ProductRepository : inyecta
  ProductsClient ..> ProductRepository : HTTP / JWT
```

## Organización por paquetes (nombres reales)

- `backend-productos/src/routes`: `createAuthRouter`, `createProductRouter`.
- `backend-productos/src/services`: `AuthService`, `ProductService`.
- `backend-productos/src/repositories`: `ProductRepository`.
- `backend-productos/src/middleware`: `createAuthMiddleware`, `asyncHandler`.
- `backend-ventas/app/routes`: endpoints `auth`, `users`, `sales`, `reports`, `external`, `forecast`.
- `backend-ventas/app`: `UserRepository`, `RoleRepository`, `SaleRepository`, `ProductsClient`, funciones JWT y modelos Pydantic.
