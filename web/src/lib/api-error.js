function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function apiErrorMessage(body, status) {
  if (!isRecord(body)) return `Error HTTP ${status}`;
  const detail = body.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .filter(isRecord)
      .map((item) => item.msg)
      .filter((message) => typeof message === "string");
    if (messages.length) return messages.join("; ");
  }
  if (typeof body.error === "string") return body.error;
  return `Error HTTP ${status}`;
}
