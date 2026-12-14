import { useCallback, useEffect, useRef, useState } from "react";

export function summarizeBackendHealth(states) {
  const values = Object.values(states || {});
  if (values.some((state) => state.status === "disconnected")) return "disconnected";
  if (values.some((state) => state.status === "degraded" || state.status === "checking")) return "degraded";
  return values.length && values.every((state) => state.status === "connected") ? "connected" : "degraded";
}

export function useBackendHealth(urls) {
  const [states, setStates] = useState({
    products: { status: "checking", checkedAt: null },
    sales: { status: "checking", checkedAt: null },
  });
  const inFlight = useRef(false);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const entries = await Promise.all(["products", "sales"].map(async (key) => {
      const base = urls[key];
      if (!base) return [key, { status: "disconnected", checkedAt: new Date() }];
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const response = await fetch(`${base}/health`, { signal: controller.signal, cache: "no-store" });
        clearTimeout(timeout);
        const body = await response.json().catch(() => null);
        if (response.ok && body?.status === "ok") {
          return [key, { status: "connected", checkedAt: new Date(), detail: body.database }];
        }
        return [key, { status: "degraded", checkedAt: new Date(), detail: body?.database || "sin conexión" }];
      } catch {
        return [key, { status: "disconnected", checkedAt: new Date() }];
      }
    }));
    setStates(Object.fromEntries(entries));
    inFlight.current = false;
  }, [urls]);

  useEffect(() => {
    check();
    const interval = window.setInterval(check, 60 * 1000);
    return () => window.clearInterval(interval);
  }, [check]);

  return { states, retry: check };
}
