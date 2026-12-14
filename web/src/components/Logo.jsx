import React, { useState } from "react";

export function Logo() {
  const [visible, setVisible] = useState(true);
  return visible
    ? <img className="brand-logo" src="/assets/logo.svg" alt="Omnimex — Gestión de ventas multiplataforma" onError={() => setVisible(false)} />
    : <span className="brand-mark" aria-label="Omnimex">O</span>;
}
