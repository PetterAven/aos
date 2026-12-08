const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { HttpError } = require("../errors");
const { ROLES } = require("../middleware/auth");

class AuthService {
  constructor({ users = [], email, passwordHash, role, jwtSecret, jwtIssuer, expiresIn = "8h", authServiceUrl = "" }) {
    this.users = users.length
      ? users.map((user) => ({ ...user, email: user.email.trim().toLowerCase() }))
      : email && passwordHash
        ? [{ email: email.trim().toLowerCase(), passwordHash, role }]
        : [];
    this.jwtSecret = jwtSecret;
    this.jwtIssuer = jwtIssuer;
    this.expiresIn = expiresIn;
    this.authServiceUrl = authServiceUrl.replace(/\/+$/, "");
  }

  async login(email, password) {
    if (this.authServiceUrl) {
      let response;
      try {
        response = await fetch(`${this.authServiceUrl}/api/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          signal: AbortSignal.timeout(5000)
        });
      } catch (error) {
        throw new HttpError(503, "El servicio de autenticación no está disponible.");
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const status = response.status === 401 ? 401 : response.status >= 500 ? 503 : 400;
        throw new HttpError(status, body.detail || "No fue posible iniciar sesión.");
      }
      return body;
    }
    if (!this.users.length) {
      throw new HttpError(503, "Autenticación no configurada; define la cuenta de bootstrap.");
    }
    const user = this.users.find((candidate) => candidate.email === email.trim().toLowerCase());
    if (!user || !ROLES.includes(user.role) || !await bcrypt.compare(password, user.passwordHash)) {
      throw new HttpError(401, "Correo o contraseña incorrectos.");
    }
    const token = jwt.sign(
      { role: user.role },
      this.jwtSecret,
      { subject: user.email, issuer: this.jwtIssuer, expiresIn: this.expiresIn }
    );
    return { access_token: token, token_type: "Bearer", role: user.role };
  }
}

module.exports = { AuthService };
