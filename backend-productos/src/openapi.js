const swaggerDocument = {
  openapi: "3.0.3",
  info: {
    title: "Omnimex - API de productos",
    version: "1.0.0",
    description: "Autenticación JWT, catálogo y operaciones transaccionales de inventario."
  },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" }
    }
  },
  paths: {
    "/auth/login": {
      post: {
        summary: "Iniciar sesión de bootstrap",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["email", "password"], properties: { email: { type: "string", format: "email" }, password: { type: "string" } } } } }
        },
        responses: { "200": { description: "Token JWT" }, "401": { description: "Credenciales incorrectas" }, "503": { description: "Cuenta no configurada" } }
      }
    },
    "/products": {
      get: {
        summary: "Listar productos",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Productos paginados" }, "401": { description: "No autenticado" } }
      },
      post: {
        summary: "Crear producto (Administrador)",
        security: [{ bearerAuth: [] }],
        responses: { "201": { description: "Producto creado" }, "400": { description: "Datos inválidos" } }
      }
    },
    "/products/{id}": {
      get: { summary: "Consultar producto", security: [{ bearerAuth: [] }], responses: { "200": { description: "Producto" }, "404": { description: "No encontrado" } } },
      patch: { summary: "Actualizar producto (Administrador)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Producto actualizado" } } },
      delete: { summary: "Eliminar producto (Administrador)", security: [{ bearerAuth: [] }], responses: { "204": { description: "Eliminado" } } }
    },
    "/products/meta/categories": {
      get: { summary: "Listar categorías", security: [{ bearerAuth: [] }], responses: { "200": { description: "Categorías de productos" } } }
    },
    "/products/meta/suppliers": {
      get: { summary: "Listar proveedores", security: [{ bearerAuth: [] }], responses: { "200": { description: "Proveedores de catálogo" } } }
    },
    "/products/internal/stock/decrement": {
      post: { summary: "Descontar stock atómicamente (Administrador/Vendedor)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Stock actualizado" }, "409": { description: "Stock insuficiente; operación revertida" } } }
    },
    "/products/internal/stock/restock": {
      post: { summary: "Reponer stock (Administrador o compensación del servicio de ventas)", security: [{ bearerAuth: [] }], responses: { "200": { description: "Stock actualizado" } } }
    }
  }
};

module.exports = { swaggerDocument };
