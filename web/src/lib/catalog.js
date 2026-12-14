export function filterAndSortProducts(products, { search = "", categoryId = "", supplierId = "", lowStock = false, priceMin = "", priceMax = "", sort = "name" } = {}) {
  const normalizedSearch = search.trim().toLocaleLowerCase("es");
  const filtered = products.filter((product) => {
    if (categoryId && String(product.categoria_id) !== String(categoryId)) return false;
    if (supplierId && String(product.proveedor_id) !== String(supplierId)) return false;
    if (lowStock && !(Number(product.stock) < 10)) return false;
    if (priceMin !== "" && Number(product.precio) < Number(priceMin)) return false;
    if (priceMax !== "" && Number(product.precio) > Number(priceMax)) return false;
    if (!normalizedSearch) return true;
    return `${product.nombre || ""} ${product.sku || ""}`.toLocaleLowerCase("es").includes(normalizedSearch);
  });

  return [...filtered].sort((left, right) => {
    if (sort === "price") return Number(left.precio) - Number(right.precio);
    if (sort === "stock") return Number(left.stock) - Number(right.stock);
    return String(left.nombre).localeCompare(String(right.nombre), "es", { sensitivity: "base" });
  });
}

export function paginateProducts(products, page, pageSize = 15) {
  const pageCount = Math.max(1, Math.ceil(products.length / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = (safePage - 1) * pageSize;
  return {
    page: safePage,
    pageCount,
    start,
    end: Math.min(start + pageSize, products.length),
    items: products.slice(start, start + pageSize),
  };
}
