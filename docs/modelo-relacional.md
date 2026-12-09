# Modelo relacional PostgreSQL

```mermaid
erDiagram
  CATEGORIAS ||--o{ PRODUCTOS : clasifica
  PROVEEDORES ||--o{ PRODUCTOS : suministra
  CATEGORIAS {
    uuid id PK
    varchar nombre UK
    text descripcion
    timestamptz created_at
  }
  PROVEEDORES {
    uuid id PK
    varchar nombre UK
    varchar email
    varchar telefono
    timestamptz created_at
  }
  PRODUCTOS {
    uuid id PK
    varchar nombre
    varchar sku UK
    numeric precio
    integer stock
    uuid categoria_id FK
    uuid proveedor_id FK
    timestamptz created_at
    timestamptz updated_at
  }
```

## Normalización y reglas

`database/schema.sql` contiene el esquema. Categorías y proveedores viven en tablas separadas; `productos` guarda sus claves foráneas, no copia nombre/descrición de las entidades relacionadas. Los atributos son atómicos y cada tabla tiene una clave primaria. Nombre de categoría/proveedor y SKU son únicos. Precio y stock tienen restricciones `CHECK`; las FK protegen integridad referencial.

El diseño satisface 1FN (campos escalares, sin listas), 2FN (clave primaria simple, no hay dependencias parciales) y 3FN (cada atributo no clave depende de la clave de su tabla y no de otro atributo no clave). Los índices de categoría, proveedor, stock y nombre normalizado apoyan filtros de catálogo e inventario.
