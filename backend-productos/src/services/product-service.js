const { HttpError } = require("../errors");

class ProductService {
  constructor(productRepository) {
    this.products = productRepository;
  }

  list(filters) {
    return this.products.list(filters);
  }

  listCategories() {
    return this.products.listCategories();
  }

  listSuppliers() {
    return this.products.listSuppliers();
  }

  async get(id) {
    const product = await this.products.getById(id);
    if (!product) throw new HttpError(404, "Producto no encontrado.");
    return product;
  }

  async getBySku(sku) {
    const product = await this.products.getBySku(sku);
    if (!product) throw new HttpError(404, "Producto no encontrado.");
    return product;
  }

  create(product) {
    return this.products.create(product);
  }

  async update(id, product) {
    const updated = await this.products.update(id, product);
    if (!updated) throw new HttpError(404, "Producto no encontrado.");
    return updated;
  }

  async remove(id) {
    const removed = await this.products.remove(id);
    if (!removed) throw new HttpError(404, "Producto no encontrado.");
  }

  changeStock(items, direction) {
    return this.products.changeStock(items, direction);
  }
}

module.exports = { ProductService };
