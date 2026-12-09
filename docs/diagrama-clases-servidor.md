# Clases y paquetes del servidor

Los nombres y operaciones siguientes corresponden a clases, módulos y funciones presentes en el código actual.

```mermaid
classDiagram
  namespace backend_productos.src.repositories {
    class ProductRepository {
      -pool
      +list(filters)
      +getById(id)
      +listCategories()
      +listSuppliers()
      +create(product)
      +update(id, product)
      +remove(id)
      +changeStock(items, direction)
    }
  }
  namespace backend_productos.src.services {
    class ProductService {
      -products
      +list(filters)
      +listCategories()
      +listSuppliers()
      +get(id)
      +create(product)
      +update(id, product)
      +remove(id)
      +changeStock(items, direction)
    }
    class AuthService {
      -users
      -jwtSecret
      -authServiceUrl
      +login(email, password)
    }
  }
  namespace backend_ventas.app {
    class ProductsClient {
      -base_url
      -settings
      +get_product(product_id, user_token)
      +list_products(user_token, categoria_id, limit)
      +decrement_stock(items)
      +compensate_stock(items)
    }
    class RoleRepository {
      -collection
      +ensure_defaults()
      +exists(name)
      +list()
    }
    class UserRepository {
      -collection
      -sales
      +ensure_indexes()
      +list()
      +get_by_id(user_id)
      +get_by_email(email)
      +create(document)
      +update(user_id, changes)
      +has_sales(user_id)
      +delete(user_id)
    }
    class SaleRepository {
      -collection
      +ensure_indexes()
      +create(document)
      +get_by_id(sale_id)
      +list(filters, limit)
    }
  }
  ProductService --> ProductRepository : inyecta repositorio
  ProductsClient ..> ProductService : HTTP REST / JWT
```

## Paquetes y archivos reales

- `backend-productos/src/routes`: routers Express; `src/services`: `ProductService` y `AuthService`; `src/repositories`: `ProductRepository`; `src/middleware`: autenticación/roles.
- `backend-ventas/app/routes`: routers `auth`, `users`, `sales`, `reports`, `external`, `forecast`; `app/repositories.py`: repositorios Mongo; `app/products_client.py`: HTTP hacia productos; `app/models.py`: modelos Pydantic.
- Los atributos privados del diagrama representan dependencias guardadas por los constructores (por ejemplo, `ProductRepository.pool` y `UserRepository.collection`).
