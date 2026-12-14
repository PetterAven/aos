import { describe, expect, it } from "vitest";
import { filterAndSortProducts, paginateProducts } from "./catalog";

describe("catálogo compacto", () => {
  it("filtra por búsqueda, categoría y stock bajo", () => {
    const products = [
      { id: "1", nombre: "Arroz 1 kg", sku: "ARZ-1", categoria_id: "10", precio: 30, stock: 6 },
      { id: "2", nombre: "Aceite 850 ml", sku: "ACE-850", categoria_id: "11", precio: 50, stock: 20 },
      { id: "3", nombre: "Frijol 1 kg", sku: "FRI-1", categoria_id: "10", precio: 27, stock: 5 },
    ];

    expect(filterAndSortProducts(products, { search: "ace", lowStock: false })).toHaveLength(1);
    expect(filterAndSortProducts(products, { categoryId: "10", lowStock: true }).map((p) => p.id)).toEqual(["1", "3"]);
  });

  it("filtra por proveedor y rango de precio", () => {
    const products = [
      { id: "1", nombre: "Arroz", sku: "A", proveedor_id: "p1", categoria_id: "10", precio: 30, stock: 20 },
      { id: "2", nombre: "Aceite", sku: "B", proveedor_id: "p2", categoria_id: "11", precio: 55, stock: 5 },
    ];
    expect(filterAndSortProducts(products, { supplierId: "p2", priceMin: "50", priceMax: "60" }).map((p) => p.id)).toEqual(["2"]);
  });

  it("pagina 15 productos y reporta el rango mostrado", () => {
    const products = Array.from({ length: 32 }, (_, index) => ({ id: String(index), nombre: `P${index}` }));
    expect(paginateProducts(products, 1).end).toBe(15);
    expect(paginateProducts(products, 2).items).toHaveLength(15);
    expect(paginateProducts(products, 3).items).toHaveLength(2);
  });
});
