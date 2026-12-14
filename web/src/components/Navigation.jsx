import React from "react";

export const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "pos", label: "Punto de venta", icon: "＋" },
  { id: "catalog", label: "Catálogo", icon: "▤" },
  { id: "inventory", label: "Inventario", icon: "◫" },
  { id: "sales", label: "Mis ventas", icon: "↗" },
  { id: "users", label: "Usuarios y roles", icon: "◎", roles: ["Administrador"] },
  { id: "reports", label: "Reportes", icon: "≡", roles: ["Administrador", "Consultor"] },
  { id: "assistant", label: "Asistente IA", icon: "✦", roles: ["Administrador", "Vendedor"] },
  { id: "services", label: "Servicios externos", icon: "◌" },
  { id: "help", label: "Ayuda / Defensa", icon: "?" },
];

export function Navigation({ role, activeView, onNavigate }) {
  const items = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
  return (
    <aside className="sidebar" aria-label="Navegación principal">
      <nav>
        {items.map((item) => (
          <button key={item.id} type="button" className={activeView === item.id ? "nav-item active" : "nav-item"} aria-current={activeView === item.id ? "page" : undefined} onClick={() => onNavigate(item.id)}>
            <span className="nav-icon" aria-hidden="true">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </aside>
  );
}
