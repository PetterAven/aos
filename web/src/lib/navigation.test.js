import { describe, expect, it } from "vitest";
import { normalizeView } from "./navigation";

describe("navegación por rol", () => {
  it("normaliza rutas hash conocidas", () => {
    expect(normalizeView("#/catalog", "Vendedor")).toBe("catalog");
  });

  it("rechaza usuarios de rol inválido para vistas administrativas", () => {
    expect(normalizeView("#/users", "Consultor")).toBe("dashboard");
    expect(normalizeView("#/assistant", "Consultor")).toBe("dashboard");
  });

  it("permite reportes a Administrador y Consultor", () => {
    expect(normalizeView("#/reports", "Administrador")).toBe("reports");
    expect(normalizeView("#/reports", "Consultor")).toBe("reports");
  });
});
