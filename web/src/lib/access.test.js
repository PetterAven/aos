import { describe, expect, it } from "vitest";
import { canCreateSales, canManageProducts, canSeeReports, formatCurrency } from "./access";

describe("permisos por rol", () => {
  it("permite administrar catálogo solo al Administrador", () => {
    expect(canManageProducts("Administrador")).toBe(true);
    expect(canManageProducts("Vendedor")).toBe(false);
    expect(canManageProducts("Consultor")).toBe(false);
  });

  it("permite crear ventas a Administrador y Vendedor", () => {
    expect(canCreateSales("Administrador")).toBe(true);
    expect(canCreateSales("Vendedor")).toBe(true);
    expect(canCreateSales("Consultor")).toBe(false);
  });

  it("permite reportes de lectura a Administrador y Consultor", () => {
    expect(canSeeReports("Administrador")).toBe(true);
    expect(canSeeReports("Consultor")).toBe(true);
    expect(canSeeReports("Vendedor")).toBe(false);
  });
});

describe("formatCurrency", () => {
  it("formatea moneda y protege valores vacíos", () => {
    expect(formatCurrency(15, "USD")).toContain("15.00");
    expect(formatCurrency(undefined)).toContain("0.00");
  });
});
