export function canManageProducts(role) {
  return role === "Administrador";
}

export function canCreateSales(role) {
  return role === "Administrador" || role === "Vendedor";
}

export function canSeeReports(role) {
  return role === "Administrador" || role === "Consultor";
}

export function formatCurrency(amount, currency = "MXN") {
  const numeric = Number(amount);
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numeric) ? numeric : 0);
}
