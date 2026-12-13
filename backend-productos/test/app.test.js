const request = require("supertest");
const jwt = require("jsonwebtoken");
const { createApp } = require("../src/app");

const jwtSecret = "test-secret-with-more-than-thirty-two-characters";
const jwtIssuer = "omnimex";

function createTestApp({ role = "Administrador", productService = {}, healthCheck } = {}) {
  const authService = {
    login: jest.fn(async () => ({ access_token: "mock-token", token_type: "Bearer", role }))
  };
  const app = createApp({
    productService: {
      list: jest.fn(async () => []),
      get: jest.fn(async () => ({ id: "00000000-0000-4000-8000-000000000001" })),
      create: jest.fn(async (value) => value),
      update: jest.fn(async (id, value) => ({ id, ...value })),
      remove: jest.fn(async () => undefined),
      changeStock: jest.fn(async (items) => items),
      ...productService
    },
    authService,
    jwtSecret,
    jwtIssuer,
    healthCheck
  });
  const token = jwt.sign(
    { role },
    jwtSecret,
    { subject: "demo@omnimex.local", issuer: jwtIssuer, expiresIn: "1h" }
  );
  return { app, token, authService };
}

describe("API de productos", () => {
  test("health valida que PostgreSQL responda", async () => {
    const healthCheck = jest.fn(async () => undefined);
    const { app } = createTestApp({ healthCheck });
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body.database).toBe("ok");
    expect(healthCheck).toHaveBeenCalledTimes(1);
  });

  test("health devuelve 503 si PostgreSQL no responde", async () => {
    const healthCheck = jest.fn(async () => { throw new Error("offline"); });
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const { app } = createTestApp({ healthCheck });
    const response = await request(app).get("/health");
    log.mockRestore();
    expect(response.status).toBe(503);
    expect(response.body.database).toBe("unavailable");
  });

  test("inicia sesión y entrega un JWT", async () => {
    const { app, authService } = createTestApp();
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "demo@omnimex.local", password: "example" });
    expect(response.status).toBe(200);
    expect(response.body.token_type).toBe("Bearer");
    expect(authService.login).toHaveBeenCalledWith("demo@omnimex.local", "example");
  });

  test("requiere autenticación para consultar el catálogo", async () => {
    const { app } = createTestApp();
    const response = await request(app).get("/api/products");
    expect(response.status).toBe(401);
  });

  test("permite listar productos con token", async () => {
    const productService = { list: jest.fn(async () => [{ sku: "OMX-AB-001" }]) };
    const { app, token } = createTestApp({ productService });
    const response = await request(app)
      .get("/api/products")
      .set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([{ sku: "OMX-AB-001" }]);
  });

  test("rechaza cantidades de inventario no positivas", async () => {
    const { app, token } = createTestApp();
    const response = await request(app)
      .post("/api/products/internal/stock/decrement")
      .set("Authorization", `Bearer ${token}`)
      .send({ items: [{ producto_id: "00000000-0000-4000-8000-000000000001", cantidad: 0 }] });
    expect(response.status).toBe(400);
  });

  test("aplica autorización de rol para crear productos", async () => {
    const { app, token } = createTestApp({ role: "Vendedor" });
    const response = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Arroz 1 kg",
        sku: "OMX-TEST-1",
        precio: 30,
        stock: 5,
        categoria_id: "00000000-0000-4000-8000-000000000001",
        proveedor_id: "00000000-0000-4000-8000-000000000002"
      });
    expect(response.status).toBe(403);
  });

  test("permite consultar un producto por SKU a los tres roles", async () => {
    const productService = {
      getBySku: jest.fn(async (sku) => ({ id: "00000000-0000-4000-8000-000000000001", sku, nombre: "Aguacate kg" }))
    };
    for (const role of ["Administrador", "Vendedor", "Consultor"]) {
      const { app, token } = createTestApp({ role, productService });
      const response = await request(app)
        .get("/api/products/sku/OMX-FR-001")
        .set("Authorization", `Bearer ${token}`);
      expect(response.status).toBe(200);
      expect(response.body.data.sku).toBe("OMX-FR-001");
    }
  });
});
