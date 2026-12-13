const { categories, suppliers, productSku } = require("../scripts/seed");

describe("catálogo inicial", () => {
  const products = categories.flatMap((category) => category.products);

  test("incluye exactamente 200 productos con nombres únicos", () => {
    expect(products).toHaveLength(200);
    expect(new Set(products).size).toBe(products.length);
  });

  test("cada categoría y proveedor de muestra tiene nombre", () => {
    expect(categories.every((category) => category.code && category.name)).toBe(true);
    expect(suppliers.length).toBeGreaterThan(0);
  });

  test("genera un SKU único para cada producto del catálogo", () => {
    const skus = categories.flatMap((category) =>
      category.products.map((_, index) => productSku(category.code, index))
    );
    expect(skus).toHaveLength(200);
    expect(new Set(skus).size).toBe(200);
  });

  test("incluye artículos reconocibles de cómputo", () => {
    expect(products).toEqual(expect.arrayContaining([
      "Laptop 14 pulgadas",
      "Mouse inalámbrico USB",
      "Teclado USB",
      "Monitor LED 24 pulgadas",
      "Audífonos con micrófono"
    ]));
  });

  test("incluye frutas y verduras principales por kilo", () => {
    expect(products).toEqual(expect.arrayContaining([
      "Aguacate kg",
      "Jitomate kg",
      "Limón kg",
      "Cebolla kg",
      "Plátano kg",
      "Manzana kg"
    ]));
  });
});
