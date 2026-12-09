# Modelo NoSQL MongoDB Atlas

```mermaid
erDiagram
  ROLES ||--o{ USUARIOS : asigna
  USUARIOS ||--o{ VENTAS : vendedor
  VENTAS ||--|{ ITEMS : contiene
  ROLES {
    ObjectId _id
    string nombre UK
    string descripcion
  }
  USUARIOS {
    ObjectId _id
    string nombre
    string email UK
    string password_hash
    string role
    datetime created_at
  }
  VENTAS {
    ObjectId _id
    string vendedor_id
    array items
    decimal total
    datetime fecha
    string estado
  }
```

## Ejemplos de documentos

```json
{
  "_id": "ObjectId",
  "nombre": "Vendedora de ejemplo",
  "email": "vendedor@example.test",
  "password_hash": "$2b$...",
  "role": "Vendedor",
  "created_at": "ISODate"
}
```

```json
{
  "_id": "ObjectId",
  "vendedor_id": "ObjectId del vendedor como texto",
  "items": [
    {
      "producto_id": "UUID PostgreSQL",
      "nombre": "Arroz extra de grano largo 1 kg",
      "cantidad": 2,
      "precio_unitario": 29.99
    }
  ],
  "total": 59.98,
  "fecha": "ISODate",
  "estado": "completada"
}
```

MongoDB no impone FK: FastAPI verifica el rol y usuario antes de crear ventas y rechaza el borrado de usuarios cuyo `vendedor_id` aparece en `ventas`. Se crean índices únicos de email y compuestos para consultas por vendedor/fecha y producto.
