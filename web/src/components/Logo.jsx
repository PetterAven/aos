import React, { useState } from "react";

export function Logo() {
  const [visible, setVisible] = useState(true);
  return visible
    ? <img className="brand-logo" src="/assets/logo.png" alt="Omnimexus — Commercial Operating System" onError={() => setVisible(false)} />
    : <span className="brand-mark" aria-label="Omnimex">O</span>;
}
