export const VIEW_ROLES = {
  users: ["Administrador"],
  reports: ["Administrador", "Consultor"],
  assistant: ["Administrador", "Vendedor"],
};

export function normalizeView(hash, role) {
  const view = String(hash || "").replace(/^#\/?/, "") || "dashboard";
  const allowedRoles = VIEW_ROLES[view];
  if (allowedRoles && !allowedRoles.includes(role)) return "dashboard";
  return view;
}
