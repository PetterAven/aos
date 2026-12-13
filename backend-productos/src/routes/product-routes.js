const express = require("express");
const { z } = require("zod");
const asyncHandler = require("../middleware/async-handler");
const { HttpError } = require("../errors");

const uuid = z.string().uuid();
const productSchema = z.object({
  nombre: z.string().trim().min(1).max(180),
  sku: z.string().trim().min(1).max(64),
  precio: z.number().finite().nonnegative(),
  stock: z.number().int().nonnegative(),
  categoria_id: uuid,
  proveedor_id: uuid
}).strict();
const updateSchema = productSchema.partial().strict();
const stockSchema = z.object({
  items: z.array(z.object({
    producto_id: uuid,
    cantidad: z.number().int().positive()
  }).strict()).min(1).max(100)
}).strict();

function parseOrThrow(schema, input, message) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new HttpError(400, message);
  return parsed.data;
}

function createProductRouter({ productService, authenticate, authorize, authorizeInventory }) {
  const router = express.Router();
  router.use(authenticate);

  router.get("/", authorize("Administrador", "Vendedor", "Consultor"), asyncHandler(async (req, res) => {
    const querySchema = z.object({
      search: z.string().trim().max(100).optional(),
      categoria_id: uuid.optional(),
      stock_bajo: z.coerce.number().int().nonnegative().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().nonnegative().default(0)
    }).strict();
    const filters = parseOrThrow(querySchema, req.query, "Filtros de búsqueda inválidos.");
    const products = await productService.list({
      search: filters.search,
      categoriaId: filters.categoria_id,
      lowStock: filters.stock_bajo,
      limit: filters.limit,
      offset: filters.offset
    });
    res.json({ data: products, pagination: { limit: filters.limit, offset: filters.offset } });
  }));

  router.get("/meta/categories", authorize("Administrador", "Vendedor", "Consultor"), asyncHandler(async (req, res) => {
    res.json({ data: await productService.listCategories() });
  }));

  router.get("/meta/suppliers", authorize("Administrador", "Vendedor", "Consultor"), asyncHandler(async (req, res) => {
    res.json({ data: await productService.listSuppliers() });
  }));

  router.get("/sku/:sku", authorize("Administrador", "Vendedor", "Consultor"), asyncHandler(async (req, res) => {
    const sku = z.string().trim().min(1).max(64).parse(req.params.sku);
    res.json({ data: await productService.getBySku(sku) });
  }));

  router.get("/:id", authorize("Administrador", "Vendedor", "Consultor"), asyncHandler(async (req, res) => {
    const id = parseOrThrow(uuid, req.params.id, "Identificador de producto inválido.");
    res.json({ data: await productService.get(id) });
  }));

  router.post("/", authorize("Administrador"), asyncHandler(async (req, res) => {
    const product = parseOrThrow(productSchema, req.body, "Datos del producto inválidos.");
    res.status(201).json({ data: await productService.create(product) });
  }));

  router.patch("/:id", authorize("Administrador"), asyncHandler(async (req, res) => {
    const id = parseOrThrow(uuid, req.params.id, "Identificador de producto inválido.");
    const product = parseOrThrow(updateSchema, req.body, "Datos del producto inválidos.");
    if (!Object.keys(product).length) throw new HttpError(400, "Debes enviar al menos un campo para actualizar.");
    res.json({ data: await productService.update(id, product) });
  }));

  router.delete("/:id", authorize("Administrador"), asyncHandler(async (req, res) => {
    const id = parseOrThrow(uuid, req.params.id, "Identificador de producto inválido.");
    await productService.remove(id);
    res.status(204).end();
  }));

  router.post("/internal/stock/decrement", authorizeInventory("inventory:decrement", "Administrador", "Vendedor"), asyncHandler(async (req, res) => {
    const body = parseOrThrow(stockSchema, req.body, "Artículos para descontar inválidos.");
    res.json({ data: await productService.changeStock(body.items, "decrement") });
  }));

  router.post("/internal/stock/restock", authorizeInventory("inventory:compensate", "Administrador"), asyncHandler(async (req, res) => {
    const body = parseOrThrow(stockSchema, req.body, "Artículos para reponer inválidos.");
    res.json({ data: await productService.changeStock(body.items, "restock") });
  }));

  return router;
}

module.exports = { createProductRouter };
