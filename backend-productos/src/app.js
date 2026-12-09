const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const swaggerUi = require("swagger-ui-express");
const { z } = require("zod");
const { HttpError } = require("./errors");
const { createAuthMiddleware } = require("./middleware/auth");
const { createAuthRouter } = require("./routes/auth-routes");
const { createProductRouter } = require("./routes/product-routes");
const { swaggerDocument } = require("./openapi");

function createApp({ productService, authService, jwtSecret, jwtIssuer, corsOrigins = [], healthCheck }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origen no permitido por CORS."));
    }
  }));
  app.use(express.json({ limit: "100kb" }));
  app.get("/health", async (req, res) => {
    if (!healthCheck) {
      return res.status(503).json({ status: "error", service: "backend-productos", database: "unavailable" });
    }
    try {
      await healthCheck();
      return res.json({ status: "ok", service: "backend-productos", database: "ok" });
    } catch (error) {
      console.error("Health check de PostgreSQL falló:", error.message);
      return res.status(503).json({ status: "error", service: "backend-productos", database: "unavailable" });
    }
  });
  app.use("/docs", (req, res, next) => {
    res.removeHeader("Content-Security-Policy");
    next();
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
  app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), createAuthRouter(authService));

  const { authenticate, authorize, authorizeInventory } = createAuthMiddleware({ jwtSecret, jwtIssuer });
  app.use("/api/products", createProductRouter({ productService, authenticate, authorize, authorizeInventory }));

  app.use((req, res, next) => next(new HttpError(404, "Ruta no encontrada.")));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: "Solicitud inválida." });
    }
    if (error.code === "23505") {
      return res.status(409).json({ error: "Ya existe un producto con ese SKU." });
    }
    if (error.code === "23503") {
      return res.status(400).json({ error: "La categoría o el proveedor no existen." });
    }
    if (error.message === "Origen no permitido por CORS.") {
      return res.status(403).json({ error: error.message });
    }
    console.error("Error en backend-productos:", error.message);
    return res.status(500).json({ error: "Error interno del servidor." });
  });
  return app;
}

module.exports = { createApp };
