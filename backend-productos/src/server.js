require("dotenv").config();
const { createApp } = require("./app");
const { ProductRepository } = require("./repositories/product-repository");
const { ProductService } = require("./services/product-service");
const { AuthService } = require("./services/auth-service");
const { createPool } = require("./db/pool");

const required = ["DATABASE_URL", "JWT_SECRET"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Faltan variables requeridas: ${missing.join(", ")}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET debe tener al menos 32 caracteres.");
  process.exit(1);
}

const pool = createPool({
  connectionString: process.env.DATABASE_URL,
  sslMode: process.env.PGSSLMODE
});
const repository = new ProductRepository(pool);
const productService = new ProductService(repository);
let configuredUsers = [];
if (process.env.AUTH_USERS_JSON) {
  try {
    configuredUsers = JSON.parse(process.env.AUTH_USERS_JSON);
    if (!Array.isArray(configuredUsers) || configuredUsers.some((user) =>
      !user.email || !user.passwordHash || !["Administrador", "Vendedor", "Consultor"].includes(user.role)
    )) {
      throw new Error("AUTH_USERS_JSON debe ser una lista de usuarios con email, passwordHash y role válidos.");
    }
  } catch (error) {
    console.error(`Configuración AUTH_USERS_JSON inválida: ${error.message}`);
    process.exit(1);
  }
}
const authService = new AuthService({
  users: configuredUsers,
  email: process.env.AUTH_BOOTSTRAP_EMAIL,
  passwordHash: process.env.AUTH_BOOTSTRAP_PASSWORD_HASH,
  role: process.env.AUTH_BOOTSTRAP_ROLE,
  jwtSecret: process.env.JWT_SECRET,
  jwtIssuer: process.env.JWT_ISSUER || "omnimex",
  expiresIn: process.env.JWT_EXPIRES_IN || "8h",
  authServiceUrl: process.env.AUTH_SERVICE_URL || ""
});
const app = createApp({
  productService,
  authService,
  jwtSecret: process.env.JWT_SECRET,
  jwtIssuer: process.env.JWT_ISSUER || "omnimex",
  corsOrigins: (process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
  healthCheck: () => pool.query("SELECT 1")
});

const port = Number(process.env.PORT) || 3001;
const server = app.listen(port, () => console.log(`backend-productos escuchando en puerto ${port}`));

async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
