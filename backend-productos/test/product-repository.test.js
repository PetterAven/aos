const { ProductRepository } = require("../src/repositories/product-repository");

describe("ProductRepository.changeStock", () => {
  test("revierte todos los descuentos si una línea no tiene stock suficiente", async () => {
    const calls = [];
    const client = {
      query: jest.fn(async (sql) => {
        calls.push(sql);
        if (sql.startsWith("UPDATE")) {
          return calls.filter((entry) => entry.startsWith("UPDATE")).length === 1
            ? { rowCount: 1, rows: [{ id: "p1", stock: 3 }] }
            : { rowCount: 0, rows: [] };
        }
        if (sql.startsWith("SELECT")) return { rowCount: 1, rows: [{ id: "p2" }] };
        return { rowCount: 0, rows: [] };
      }),
      release: jest.fn()
    };
    const repository = new ProductRepository({ connect: jest.fn(async () => client) });

    await expect(repository.changeStock([
      { producto_id: "p1", cantidad: 2 },
      { producto_id: "p2", cantidad: 8 }
    ], "decrement")).rejects.toMatchObject({ status: 409 });

    expect(calls).toContain("ROLLBACK");
    expect(calls).not.toContain("COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(calls.some((sql) => sql.includes("stock >= $1"))).toBe(true);
  });

  test("confirma el descuento completo al tener stock disponible", async () => {
    const client = {
      query: jest.fn(async (sql) => sql.startsWith("UPDATE")
        ? { rowCount: 1, rows: [{ id: "p1", stock: 2 }] }
        : { rowCount: 0, rows: [] }),
      release: jest.fn()
    };
    const repository = new ProductRepository({ connect: jest.fn(async () => client) });

    const result = await repository.changeStock([{ producto_id: "p1", cantidad: 3 }], "decrement");

    expect(result).toEqual([{ id: "p1", stock: 2 }]);
    expect(client.query).toHaveBeenCalledWith("COMMIT");
  });
});
