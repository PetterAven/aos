const { HttpError } = require("../errors");

class ProductRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async list({ search, categoriaId, lowStock, limit, offset }) {
    const values = [];
    const where = [];
    if (search) {
      values.push(`%${search}%`);
      where.push(`(p.nombre ILIKE $${values.length} OR p.sku ILIKE $${values.length})`);
    }
    if (categoriaId) {
      values.push(categoriaId);
      where.push(`p.categoria_id = $${values.length}`);
    }
    if (lowStock !== undefined) {
      values.push(lowStock);
      where.push(`p.stock <= $${values.length}`);
    }
    values.push(limit, offset);
    const result = await this.pool.query(
      `SELECT p.id, p.nombre, p.sku, p.precio, p.stock, p.categoria_id,
              c.nombre AS categoria, p.proveedor_id, s.nombre AS proveedor,
              p.created_at, p.updated_at
       FROM productos p
       JOIN categorias c ON c.id = p.categoria_id
       JOIN proveedores s ON s.id = p.proveedor_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY p.nombre
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    return result.rows;
  }

  async getById(id) {
    const result = await this.pool.query(
      `SELECT p.id, p.nombre, p.sku, p.precio, p.stock, p.categoria_id,
              c.nombre AS categoria, p.proveedor_id, s.nombre AS proveedor,
              p.created_at, p.updated_at
       FROM productos p
       JOIN categorias c ON c.id = p.categoria_id
       JOIN proveedores s ON s.id = p.proveedor_id
       WHERE p.id = $1`,
      [id]
    );
    return result.rows[0] || null;
  }

  async getBySku(sku) {
    const result = await this.pool.query(
      `SELECT p.id, p.nombre, p.sku, p.precio, p.stock, p.categoria_id,
              c.nombre AS categoria, p.proveedor_id, s.nombre AS proveedor,
              p.created_at, p.updated_at
       FROM productos p
       JOIN categorias c ON c.id = p.categoria_id
       JOIN proveedores s ON s.id = p.proveedor_id
       WHERE p.sku = $1`,
      [sku]
    );
    return result.rows[0] || null;
  }

  async listCategories() {
    const result = await this.pool.query(
      "SELECT id, nombre, descripcion FROM categorias ORDER BY nombre"
    );
    return result.rows;
  }

  async listSuppliers() {
    const result = await this.pool.query(
      "SELECT id, nombre FROM proveedores ORDER BY nombre"
    );
    return result.rows;
  }

  async create(product) {
    const result = await this.pool.query(
      `INSERT INTO productos (nombre, sku, precio, stock, categoria_id, proveedor_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nombre, sku, precio, stock, categoria_id, proveedor_id, created_at, updated_at`,
      [product.nombre, product.sku, product.precio, product.stock, product.categoria_id, product.proveedor_id]
    );
    return result.rows[0];
  }

  async update(id, product) {
    const fields = {
      nombre: "nombre",
      sku: "sku",
      precio: "precio",
      stock: "stock",
      categoria_id: "categoria_id",
      proveedor_id: "proveedor_id"
    };
    const entries = Object.entries(product).filter(([key]) => fields[key]);
    if (!entries.length) {
      throw new HttpError(400, "Debes enviar al menos un campo para actualizar.");
    }
    const assignments = entries.map(([key], index) => `${fields[key]} = $${index + 1}`);
    const values = entries.map(([, value]) => value);
    assignments.push("updated_at = now()");
    values.push(id);
    const result = await this.pool.query(
      `UPDATE productos SET ${assignments.join(", ")}
       WHERE id = $${values.length}
       RETURNING id, nombre, sku, precio, stock, categoria_id, proveedor_id, created_at, updated_at`,
      values
    );
    return result.rows[0] || null;
  }

  async remove(id) {
    const result = await this.pool.query("DELETE FROM productos WHERE id = $1 RETURNING id", [id]);
    return result.rowCount > 0;
  }

  async changeStock(items, direction) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const changed = [];
      for (const item of items) {
        const result = direction === "decrement"
          ? await client.query(
            `UPDATE productos SET stock = stock - $1, updated_at = now()
             WHERE id = $2 AND stock >= $1 RETURNING id, stock`,
            [item.cantidad, item.producto_id]
          )
          : await client.query(
            `UPDATE productos SET stock = stock + $1, updated_at = now()
             WHERE id = $2 RETURNING id, stock`,
            [item.cantidad, item.producto_id]
          );
        if (result.rowCount === 0) {
          const exists = await client.query("SELECT id FROM productos WHERE id = $1", [item.producto_id]);
          if (!exists.rowCount) {
            throw new HttpError(404, `Producto inexistente: ${item.producto_id}.`);
          }
          throw new HttpError(409, `Stock insuficiente para el producto ${item.producto_id}.`);
        }
        changed.push(result.rows[0]);
      }
      await client.query("COMMIT");
      return changed;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

module.exports = { ProductRepository };
