import { describe, expect, it } from "vitest";
import { formatMexicoDate, safeAssistantText, stockPresentation } from "./format";
import { summarizeBackendHealth } from "../hooks/useBackendHealth";

describe("formatos comerciales", () => {
  it("muestra fechas en México con formato es-MX", () => {
    const text = formatMexicoDate("2026-12-14T16:25:10Z");
    expect(text).toMatch(/14\/12\/2026/);
  });

  it("clasifica 10 como stock bajo y 11 como alto", () => {
    expect(stockPresentation(10).label).toBe("Stock bajo");
    expect(stockPresentation(11).label).toBe("Stock alto");
  });

  it("limpia Markdown básico sin mostrar asteriscos", () => {
    const text = safeAssistantText("*Aceite de oliva 250 ml*\n**Sugerencia**");
    expect(text).not.toContain("*");
    expect(text).toContain("Aceite de oliva 250 ml");
  });

  it("resume estados reales de health check", () => {
    expect(summarizeBackendHealth({
      products: { status: "connected" },
      sales: { status: "connected" },
    })).toBe("connected");
    expect(summarizeBackendHealth({
      products: { status: "connected" },
      sales: { status: "disconnected" },
    })).toBe("disconnected");
  });
});
