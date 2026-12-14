export function formatMexicoDate(value, options = {}) {
  if (!value) return "Sin fecha";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha inválida";
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    ...options,
  }).format(date);
}

export function stockPresentation(stock) {
  const value = Number(stock);
  if (!Number.isFinite(value) || value <= 0) return { label: "Agotado", className: "out" };
  if (value <= 10) return { label: "Stock bajo", className: "low" };
  return { label: "Stock alto", className: "high" };
}

export function safeAssistantText(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|\n)\s*[*+-]\s+/g, "$1")
    .replace(/(^|\n)\s*\d+[.)]\s+/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*/g, "")
    .replace(/[#_~]/g, "")
    .trim();
}
