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
  return new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(Number(amount) || 0);
}
