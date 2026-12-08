const jwt = require("jsonwebtoken");
const { HttpError } = require("../errors");

const ROLES = Object.freeze(["Administrador", "Vendedor", "Consultor"]);

function createAuthMiddleware({ jwtSecret, jwtIssuer }) {
  function authenticate(req, res, next) {
    const header = req.get("authorization") || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      return next(new HttpError(401, "Se requiere un token Bearer."));
    }

    try {
      req.user = jwt.verify(token, jwtSecret, { issuer: jwtIssuer });
      if (!req.user.sub || !ROLES.includes(req.user.role)) {
        throw new Error("Token claims invalid");
      }
      return next();
    } catch (error) {
      return next(new HttpError(401, "Token inválido o expirado."));
    }
  }

  function authorize(...allowedRoles) {
    return function roleGuard(req, res, next) {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return next(new HttpError(403, "No tienes permisos para esta operación."));
      }
      return next();
    };
  }

  function authorizeInventory(scope, ...allowedRoles) {
    return function inventoryGuard(req, res, next) {
      const isSalesService = req.user &&
        req.user.service === "backend-ventas" &&
        Array.isArray(req.user.scope) &&
        req.user.scope.includes(scope);
      if (isSalesService || (req.user && allowedRoles.includes(req.user.role))) {
        return next();
      }
      return next(new HttpError(403, "No tienes permisos para esta operación de inventario."));
    };
  }

  return { authenticate, authorize, authorizeInventory };
}

module.exports = { ROLES, createAuthMiddleware };
