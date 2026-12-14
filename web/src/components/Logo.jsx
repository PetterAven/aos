import React, { useState } from "react";

export function Logo({ compact = false }) {
  const [visible, setVisible] = useState(true);
  return visible
    ? <img className={compact ? "brand-logo brand-logo--compact" : "brand-logo"} src="/assets/logo.png" alt="Omnimex — Gestión de ventas multiplataforma" onError={() => setVisible(false)} />
    : <span className="brand-mark" aria-label="Omnimex">O</span>;
}
