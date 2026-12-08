const express = require("express");
const { z } = require("zod");
const asyncHandler = require("../middleware/async-handler");
const { HttpError } = require("../errors");

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(200)
}).strict();

function createAuthRouter(authService) {
  const router = express.Router();
  router.post("/login", asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Correo o contraseña inválidos.");
    res.json(await authService.login(parsed.data.email, parsed.data.password));
  }));
  return router;
}

module.exports = { createAuthRouter };
