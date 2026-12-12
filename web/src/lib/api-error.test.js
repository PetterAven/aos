import { describe, expect, it } from "vitest";
import { apiErrorMessage } from "./api-error";

describe("apiErrorMessage", () => {
  it("extracts readable messages from FastAPI validation details", () => {
    expect(apiErrorMessage({
      detail: [
        { msg: "El correo no es válido." },
        { msg: "La contraseña es obligatoria." },
      ],
    }, 422)).toBe("El correo no es válido.; La contraseña es obligatoria.");
  });

  it("preserves string details and falls back to the HTTP status", () => {
    expect(apiErrorMessage({ detail: "No autorizado." }, 401)).toBe("No autorizado.");
    expect(apiErrorMessage({ detail: [{ loc: ["body"] }] }, 422)).toBe("Error HTTP 422");
  });
});
