import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { canCreateSales, canManageProducts, canSeeReports, formatCurrency } from "./lib/access";
import { apiErrorMessage } from "./lib/api-error";
import { filterAndSortProducts, paginateProducts } from "./lib/catalog";
import { Login } from "./components/Login";
import { Logo } from "./components/Logo";
import { Navigation } from "./components/Navigation";
import { normalizeView } from "./lib/navigation";
import { formatMexicoDate, stockPresentation } from "./lib/format";
import { AssistantAnswer } from "./components/AssistantAnswer";
import { useBackendHealth } from "./hooks/useBackendHealth";
import "./style.css";

const PRODUCTS_API = import.meta.env.VITE_PRODUCTS_API_URL || "";
const SALES_API = import.meta.env.VITE_SALES_API_URL || "";

async function api(base, path, token, options = {}) {
  if (!base) throw new Error("Configura la URL del backend en las variables VITE_*.");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(`${base}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      const body = await response.json().catch(() => undefined);
      const issue = new Error(apiErrorMessage(body, response.status));
      issue.status = response.status;
      throw issue;
    }
    return response.status === 204 ? null : response.json();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new Error("La solicitud tardó demasiado (timeout de 25s).");
    }
    throw err;
  }
}

async function listAllProducts(token, search) {
  const products = [];
  let offset = 0;
  while (true) {
    const params = new URLSearchParams({ limit: "100", offset: String(offset) });
    if (search) params.set("search", search);
    const page = await api(PRODUCTS_API, `/api/products?${params}`, token);
    products.push(...page.data);
    if (page.data.length < 100) return products;
    offset += page.data.length;
  }
}

function weatherPresentation(code) {
  if (code === 0) return ["Despejado", "☀"];
  if ([1, 2].includes(code)) return ["Parcialmente nublado", "🌤"];
  if (code === 3) return ["Nublado", "☁"];
  if ([45, 48].includes(code)) return ["Neblina", "🌫"];
  if ([51, 53, 55, 56, 57, 61, 63, 65, 80, 81, 82].includes(code)) return ["Lluvia", "🌧"];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ["Nieve", "❄"];
  if ([95, 96, 99].includes(code)) return ["Tormenta", "⛈"];
  return ["Clima disponible", "🌡"];
}

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("omnimex-session") || "null"); } catch { return null; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("omnimex-cart") || "{}"); } catch { return {}; }
  });
  const [message, setMessage] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [exchangeLoading, setExchangeLoading] = useState(false);
  const [forecast, setForecast] = useState([]);
  const [sales, setSales] = useState([]);
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({ nombre: "", email: "", password: "", role: "Vendedor" });
  const [editingProduct, setEditingProduct] = useState(null);
  const [reportFilters, setReportFilters] = useState({ desde: "", hasta: "", vendedor_id: "", categoria_id: "", producto_id: "" });
  const [weather, setWeather] = useState(null);
  const [weatherNotice, setWeatherNotice] = useState("");
  const [weatherLocation, setWeatherLocation] = useState("");
  const [weatherUpdated, setWeatherUpdated] = useState(null);
  const [rates, setRates] = useState(null);
  const [currency, setCurrency] = useState("MXN");
  const [query, setQuery] = useState("");
  const catalogSearchRef = useRef(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("name");
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogView, setCatalogView] = useState("table");
  const [ticketOpen, setTicketOpen] = useState(true);
  const [saleLoading, setSaleLoading] = useState(false);
  const [reportBusy, setReportBusy] = useState("");
  const [openSections, setOpenSections] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("omnimex-open-sections") || "{}");
    } catch {
      return {};
    }
  });
  const [form, setForm] = useState({ nombre: "", sku: "", precio: "", stock: "", categoria_id: "", proveedor_id: "" });
  const role = session?.user?.role;
  const token = session?.access_token;
  const healthUrls = useMemo(() => ({
    products: PRODUCTS_API,
    sales: SALES_API,
  }), []);
  const { states: healthStates, retry: retryHealth } = useBackendHealth(healthUrls);
  const [activeView, setActiveView] = useState(() => window.location.hash.replace("#/", "") || "dashboard");
  const total = useMemo(() => Object.entries(cart).reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return sum + (Number(product?.precio || 0) * quantity);
  }, 0), [cart, products]);
  const inventoryValue = useMemo(
    () => products.reduce((sum, product) => sum + Number(product.precio || 0) * Number(product.stock || 0), 0),
    [products]
  );
  const lowStockCount = useMemo(() => products.filter((product) => Number(product.stock) > 0 && Number(product.stock) < 10).length, [products]);
  const filteredProducts = useMemo(
    () => filterAndSortProducts(products, { search: query, categoryId: categoryFilter, supplierId: supplierFilter, lowStock: lowStockOnly, priceMin, priceMax, sort: sortBy }),
    [products, query, categoryFilter, supplierFilter, lowStockOnly, priceMin, priceMax, sortBy]
  );
  const catalogPageData = useMemo(
    () => paginateProducts(filteredProducts, catalogPage, 15),
    [filteredProducts, catalogPage]
  );
  const salesToday = useMemo(() => {
    const today = new Date().toDateString();
    return sales.filter((sale) => new Date(sale.fecha).toDateString() === today).length;
  }, [sales]);
  function displayCurrency(amount) {
    const multiplier = currency === "MXN" ? 1 : Number(rates?.rates?.[currency]);
    if (!Number.isFinite(multiplier)) return "Tipo de cambio sin datos";
    return formatCurrency(Number(amount) * multiplier, currency);
  }

  function toggleSection(section) {
    setOpenSections((current) => {
      const next = { ...current, [section]: !current[section] };
      sessionStorage.setItem("omnimex-open-sections", JSON.stringify(next));
      return next;
    });
  }

  function navigate(view) {
    const allowedView = normalizeView(`#/` + view, role);
    setActiveView(allowedView);
    window.history.replaceState(null, "", `#/${allowedView}`);
    if (allowedView === "services") {
      setOpenSections((current) => {
        const next = { ...current, exchange: true, weather: true };
        sessionStorage.setItem("omnimex-open-sections", JSON.stringify(next));
        return next;
      });
    }
    document.title = `Omnimex | ${allowedView === "pos" ? "Punto de venta" : allowedView === "catalog" ? "Catálogo" : allowedView === "inventory" ? "Inventario" : allowedView}`;
    const targetId = allowedView === "pos" || allowedView === "catalog" || allowedView === "inventory" ? "catalog-section"
      : allowedView === "assistant" ? "assistant-section"
      : allowedView === "reports" ? "reports-section"
      : allowedView === "users" ? "users-section"
      : allowedView === "sales" ? "history-section"
      : allowedView === "services" ? "services-section"
      : allowedView;
    window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  useEffect(() => {
    const onHashChange = () => setActiveView(normalizeView(window.location.hash, role));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [role]);

  useEffect(() => {
    sessionStorage.setItem("omnimex-cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (activeView === "pos") {
      window.requestAnimationFrame(() => catalogSearchRef.current?.focus());
    }
  }, [activeView]);

  useEffect(() => {
    function onShortcut(event) {
      if (event.key === "/" && activeView === "pos" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        event.preventDefault();
        catalogSearchRef.current?.focus();
      }
      if (event.key === "Escape" && activeView === "pos") {
        setTicketOpen(true);
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [activeView]);

  async function login(email, password) {
    setBusy(true); setError("");
    try {
      const result = await api(SALES_API, "/api/auth/login", null, { method: "POST", body: JSON.stringify({ email, password }) });
      setSession(result); localStorage.setItem("omnimex-session", JSON.stringify(result));
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  }

  async function refreshProducts() {
    if (!token) return;
    setLoading(true); setError("");
    try {
      const [catalog, categoryList, supplierList] = await Promise.all([
        listAllProducts(token, query.trim()),
        api(PRODUCTS_API, "/api/products/meta/categories", token),
        api(PRODUCTS_API, "/api/products/meta/suppliers", token)
      ]);
      setProducts(catalog); setCategories(categoryList.data); setSuppliers(supplierList.data);
      return catalog;
    } catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }

  async function loadUsers() {
    try {
      const result = await api(SALES_API, "/api/users", token);
      setUsers(result.data);
    } catch (issue) { setError(issue.message); }
  }

  async function loadSales() {
    try {
      const result = await api(SALES_API, "/api/sales?limit=100", token);
      setSales(result.data);
    } catch (issue) { setError(issue.message); }
  }

  useEffect(() => {
    if (!token) return;
    refreshProducts();
    loadSales();
    if (role === "Administrador") loadUsers();
  }, [token, role]);

  useEffect(() => {
    if (!token) return;
    loadExchange();
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    async function refreshWeather() {
      if (!navigator.geolocation) {
        await loadWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro");
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => active && loadWeather(position.coords.latitude, position.coords.longitude),
        () => active && loadWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro"),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
      );
    }
    refreshWeather();
    const interval = window.setInterval(refreshWeather, 10 * 60 * 1000);
    return () => { active = false; window.clearInterval(interval); };
  }, [token]);

  async function createProduct(event) {
    event.preventDefault(); setMessage(""); setError("");
    try {
      await api(PRODUCTS_API, "/api/products", token, {
        method: "POST",
        body: JSON.stringify({ ...form, precio: Number(form.precio), stock: Number(form.stock) })
      });
      setForm({ nombre: "", sku: "", precio: "", stock: "", categoria_id: "", proveedor_id: "" });
      setMessage("Producto creado."); await refreshProducts();
    } catch (issue) { setError(issue.message); }
  }

  async function saveProduct(product) {
    setError(""); setMessage("");
    try {
      const { id, nombre, sku, precio, stock, categoria_id, proveedor_id } = product;
      await api(PRODUCTS_API, `/api/products/${id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ nombre, sku, precio: Number(precio), stock: Number(stock), categoria_id, proveedor_id })
      });
      setEditingProduct(null); setMessage("Producto actualizado."); await refreshProducts();
    } catch (issue) { setError(issue.message); }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`¿Eliminar ${product.nombre}?`)) return;
    try {
      await api(PRODUCTS_API, `/api/products/${product.id}`, token, { method: "DELETE" });
      setMessage("Producto eliminado."); await refreshProducts();
    } catch (issue) { setError(issue.message); }
  }

  async function createUser(event) {
    event.preventDefault(); setError(""); setMessage("");
    try {
      await api(SALES_API, "/api/users", token, { method: "POST", body: JSON.stringify(newUser) });
      setNewUser({ nombre: "", email: "", password: "", role: "Vendedor" });
      setMessage("Usuario creado."); await loadUsers();
    } catch (issue) { setError(issue.message); }
  }

  async function changeUserRole(user, nextRole) {
    try {
      await api(SALES_API, `/api/users/${user.id}`, token, { method: "PATCH", body: JSON.stringify({ role: nextRole }) });
      setMessage("Rol actualizado."); await loadUsers();
    } catch (issue) { setError(issue.message); }
  }

  async function deleteUser(user) {
    if (!window.confirm(`¿Eliminar al usuario ${user.email}?`)) return;
    try {
      await api(SALES_API, `/api/users/${user.id}`, token, { method: "DELETE" });
      setMessage("Usuario eliminado."); await loadUsers();
    } catch (issue) { setError(issue.message); }
  }

  function addToCart(product) {
    const quantity = cart[product.id] || 0;
    if (quantity >= Number(product.stock)) {
      setMessage(`Solo hay ${Number(product.stock)} unidades de ${product.nombre}.`);
      return;
    }
    setCart({ ...cart, [product.id]: quantity + 1 });
  }

  function changeCartQuantity(product, quantity) {
    if (quantity <= 0) {
      const next = { ...cart };
      delete next[product.id];
      setCart(next);
      return;
    }
    if (quantity > Number(product.stock)) {
      setMessage(`Solo hay ${Number(product.stock)} unidades de ${product.nombre}.`);
      return;
    }
    setCart({ ...cart, [product.id]: quantity });
  }

  function removeFromCart(productId) {
    const next = { ...cart };
    delete next[productId];
    setCart(next);
  }

  async function submitSale() {
    const items = Object.entries(cart).map(([producto_id, cantidad]) => ({ producto_id, cantidad }));
    if (!items.length) return;
    if (!window.confirm(`¿Registrar venta por ${displayCurrency(total)}?`)) return;
    setMessage(""); setError("");
    setSaleLoading(true);
    try {
      await api(SALES_API, "/api/sales", token, { method: "POST", body: JSON.stringify({ items }) });
      setCart({}); setMessage(`Venta registrada por ${displayCurrency(total)}. Se actualizaron ${items.length} líneas de inventario.`); await refreshProducts();
    } catch (issue) {
      if (issue.status === 409) {
        let refreshedProducts = products;
        try { refreshedProducts = await refreshProducts() || products; } catch {}
        const insufficient = items
          .map((item) => refreshedProducts.find((product) => product.id === item.producto_id))
          .find((product) => product && (cart[product.id] || 0) > Number(product.stock));
        if (insufficient) {
          setError(`Solo hay ${Number(insufficient.stock)} unidades de ${insufficient.nombre}.`);
        } else {
          setError("El stock cambió antes de registrar la venta. Revisa las unidades disponibles.");
        }
      } else {
        setError(issue.message);
      }
    } finally {
      setSaleLoading(false);
    }
  }

  async function loadForecast() {
    setMessage(""); setError("");
    try {
      const result = await api(SALES_API, "/api/ai/replenishment", token);
      setForecast(result.data);
    } catch (issue) { setError(issue.message); }
  }

  async function askAssistant(event) {
    event.preventDefault();
    if (!chatText.trim()) return;
    const questionText = chatText;
    setChatText("");
    const nextMessages = [...chatMessages, { role: "user", text: questionText }];
    setChatMessages(nextMessages);
    setChatLoading(true);
    setError("");
    try {
      const result = await api(SALES_API, "/api/ai/assistant", token, { method: "POST", body: JSON.stringify({ message: questionText }) });
      setChatMessages([...nextMessages, { role: "assistant", text: result.answer, model: result.model || "Groq / Gemini" }]);
    } catch (issue) {
      setChatMessages([...nextMessages, { role: "assistant", text: issue.message, model: "error" }]);
      setError(issue.message);
    }
    finally { setChatLoading(false); }
  }

  async function loadExchange() {
    setError(""); setExchangeLoading(true);
    try {
      const params = new URLSearchParams({ amount: "1", base: "MXN" });
      setRates(await api(SALES_API, `/api/external/exchange?${params}`, token));
    }
    catch (issue) { setError(issue.message); }
    finally { setExchangeLoading(false); }
  }

  async function loadWeather(latitude, longitude, notice = "") {
    setError("");
    setWeatherNotice(notice);
    try {
      const result = await api(SALES_API, `/api/external/weather?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`, token);
      setWeather(result);
      setWeatherLocation(`${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}`);
      setWeatherUpdated(new Date());
    } catch (issue) {
      setError(issue.message);
    }
  }

  async function printProductCodes() {
    if (!products.length) {
      setError("No hay productos disponibles para imprimir.");
      return;
    }
    setError("");
    const [{ jsPDF }, qrModule] = await Promise.all([
      import("jspdf"),
      import("qrcode"),
    ]);
    const QRCode = qrModule.default || qrModule;
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const logo = await fetch("/assets/logo.png").then((response) => response.blob()).then((blob) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    })).catch(() => null);
    let y = 18;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    if (logo) pdf.addImage(logo, "PNG", 12, 8, 24, 24);
    pdf.text("Omnimex - Códigos de producto", 42, 18);
    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");
    pdf.text(`Productos: ${products.length}  |  ${new Date().toLocaleDateString("es-MX")}`, 42, 24);
    y = 38;
    for (const product of products) {
      if (y > 270) {
        pdf.addPage();
        y = 18;
      }
      pdf.setFillColor(245, 248, 251);
      pdf.roundedRect(10, y, 190, 26, 2, 2, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.text(String(product.nombre).slice(0, 55), 14, y + 7);
      pdf.setFont("helvetica", "normal");
      pdf.text(`SKU: ${product.sku}  |  ${formatCurrency(product.precio, "MXN")}`, 14, y + 13);
      try {
        const qr = await QRCode.toDataURL(product.sku, { width: 180, margin: 1 });
        pdf.addImage(qr, "PNG", 174, y + 3, 20, 20);
      } catch {
        pdf.text(product.sku, 174, y + 13);
      }
      y += 30;
    }
    pdf.save("omnimex-codigos-productos.pdf");
  }

  async function downloadReport(format, tipo = "sales") {
    setReportBusy(`${tipo}-${format}`);
    setError("");
    setMessage("");
    try {
      const params = new URLSearchParams({ tipo });
      Object.entries(reportFilters).forEach(([key, value]) => { if (value) params.set(key, value); });
      const response = await fetch(`${SALES_API}/api/reports/overview.${format}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("No se pudo generar el reporte.");
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = `omnimex-${tipo}.${format}`; anchor.click();
      URL.revokeObjectURL(objectUrl);
      setMessage(`Reporte ${tipo} ${format.toUpperCase()} descargado.`);
    } catch (issue) { setError(issue.message); }
    finally { setReportBusy(""); }
  }

  if (!session) return <Login onLogin={login} busy={busy} error={error} />;
  return (
    <div className="app-shell">
      <Navigation role={role} activeView={activeView} onNavigate={navigate} />
      <div className="app-workspace">
        <header className="topbar">
          <div className="brand"><Logo compact /><div><strong>Omnimex</strong><span>Control comercial</span></div></div>
          <label className="global-search">
            <span aria-hidden="true">⌕</span>
            <input aria-label="Búsqueda global por nombre o SKU" placeholder="Buscar producto por nombre o SKU" value={query} onChange={(event) => { setQuery(event.target.value); setCatalogPage(1); }} onKeyDown={(event) => { if (event.key === "Enter") navigate("catalog"); }} />
          </label>
          <div className="topbar-status">
            <button
              type="button"
              className={`connection-status ${healthStates.products.status === "connected" && healthStates.sales.status === "connected" ? "connected" : healthStates.products.status === "disconnected" || healthStates.sales.status === "disconnected" ? "disconnected" : "degraded"}`}
              onClick={retryHealth}
              title={`Productos: ${healthStates.products.status}; Ventas: ${healthStates.sales.status}. Último chequeo: ${healthStates.products.checkedAt ? formatMexicoDate(healthStates.products.checkedAt) : "pendiente"}`}
              aria-label="Reintentar comprobación de conexión"
            >
              <i aria-hidden="true" />
              {healthStates.products.status === "connected" && healthStates.sales.status === "connected"
                ? "Servicios conectados"
                : healthStates.products.status === "disconnected" || healthStates.sales.status === "disconnected"
                  ? "Sin conexión"
                  : "Servicios degradados"}
            </button>
            <span className="role-pill">{role}</span>
            <button className="secondary" onClick={() => { localStorage.removeItem("omnimex-session"); setSession(null); }}>Cerrar sesión</button>
          </div>
        </header>
        <main className="dashboard">
        {activeView === "dashboard" && <>
        <div id="dashboard" className="welcome"><div><p className="eyebrow">PANEL DE CONTROL</p><h1>Hola, {session.user?.nombre || session.user?.email}</h1><p className="muted">Operación comercial de Omnimex.</p></div><div className="header-tools"><label className="currency-picker">Moneda<select value={currency} onChange={(event) => { setCurrency(event.target.value); if (!rates) loadExchange(); }}><option>MXN</option><option>USD</option><option>EUR</option></select></label><div className="stat"><span>Productos visibles</span><strong>{products.length}</strong></div></div></div>
        <section className="summary-grid" aria-label="Resumen del inventario">
          <article className="summary-card"><span>Productos</span><strong>{loading ? "…" : products.length}</strong></article>
          <article className="summary-card"><span>Valor del inventario</span><strong>{loading ? "…" : displayCurrency(inventoryValue)}</strong></article>
          <article className="summary-card"><span>Ventas del día</span><strong>{salesToday}</strong></article>
          <article className="summary-card warning"><span>Stock bajo</span><strong>{lowStockCount}</strong></article>
        </section>
        </>}
        {(error || message) && <p className={`notice ${error ? "error" : "success"}`} role={error ? "alert" : "status"} aria-live={error ? "assertive" : "polite"}>{error || message}</p>}
        {["catalog", "pos", "inventory"].includes(activeView) && (
        <section id="catalog-section" className="panel catalog-panel">
          <div className="section-heading"><div><p className="eyebrow">CATÁLOGO</p><h2>Productos</h2></div><div className="table-actions">{canManageProducts(role) && <button className="secondary" onClick={printProductCodes}>Imprimir códigos</button>}<button className="secondary" onClick={refreshProducts}>{loading ? "Cargando..." : "Actualizar"}</button></div></div>
          <div className="catalog-toolbar">
            <div className="search-row"><input ref={catalogSearchRef} placeholder="Buscar por nombre o SKU" value={query} onChange={(event) => { setQuery(event.target.value); setCatalogPage(1); }} /></div>
            <select aria-label="Filtrar por categoría" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setCatalogPage(1); }}><option value="">Todas las categorías</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
            <select aria-label="Filtrar por proveedor" value={supplierFilter} onChange={(event) => { setSupplierFilter(event.target.value); setCatalogPage(1); }}><option value="">Todos los proveedores</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
            <input aria-label="Precio mínimo" type="number" min="0" placeholder="Precio mín." value={priceMin} onChange={(event) => { setPriceMin(event.target.value); setCatalogPage(1); }} />
            <input aria-label="Precio máximo" type="number" min="0" placeholder="Precio máx." value={priceMax} onChange={(event) => { setPriceMax(event.target.value); setCatalogPage(1); }} />
            <button className={lowStockOnly ? "primary" : "secondary"} onClick={() => { setLowStockOnly((value) => !value); setCatalogPage(1); }}>Solo stock bajo</button>
            <select aria-label="Ordenar catálogo" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="name">Nombre</option><option value="price">Precio</option><option value="stock">Stock</option></select>
            <div className="view-toggle" aria-label="Vista del catálogo"><button className={catalogView === "table" ? "primary" : "secondary"} onClick={() => setCatalogView("table")}>Tabla</button><button className={catalogView === "cards" ? "primary" : "secondary"} onClick={() => setCatalogView("cards")}>Tarjetas</button></div>
          </div>
          <div className="catalog-layout">
            <div className="catalog-content">
              {loading && <div className="catalog-skeletons"><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /><div className="skeleton-row" /></div>}
              {!loading && catalogView === "table" && <div className="table-scroll"><table><thead><tr><th>Producto</th><th>SKU</th><th>Categoría</th><th>Precio</th><th>Stock</th>{canCreateSales(role) && <th>Venta</th>}{canManageProducts(role) && <th>Acciones</th>}</tr></thead><tbody>
                {catalogPageData.items.map((product) => <tr key={product.id}>
                  <td>{editingProduct?.id === product.id ? <input value={editingProduct.nombre} onChange={(e) => setEditingProduct({ ...editingProduct, nombre: e.target.value })} /> : product.nombre}</td>
                  <td>{editingProduct?.id === product.id ? <input value={editingProduct.sku} onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })} /> : product.sku}</td>
                  <td>{editingProduct?.id === product.id ? <select value={editingProduct.categoria_id} onChange={(e) => setEditingProduct({ ...editingProduct, categoria_id: e.target.value })}>{categories.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select> : product.categoria}</td>
                  <td>{editingProduct?.id === product.id ? <input type="number" min="0" step="0.01" value={editingProduct.precio} onChange={(e) => setEditingProduct({ ...editingProduct, precio: e.target.value })} /> : displayCurrency(product.precio)}</td>
                  <td>{editingProduct?.id === product.id ? <input type="number" min="0" value={editingProduct.stock} onChange={(e) => setEditingProduct({ ...editingProduct, stock: e.target.value })} /> : (() => { const stock = stockPresentation(product.stock); return <span className={`stock-chip ${stock.className}`}>{stock.label} · {product.stock}</span>; })()}</td>
                  {canCreateSales(role) && <td><button className="primary add-button" disabled={Number(product.stock) <= 0 || (cart[product.id] || 0) >= Number(product.stock)} onClick={() => addToCart(product)}>+ Agregar</button></td>}
                  {canManageProducts(role) && <td>{editingProduct?.id === product.id
                    ? <div className="table-actions"><select aria-label="Proveedor" value={editingProduct.proveedor_id} onChange={(e) => setEditingProduct({ ...editingProduct, proveedor_id: e.target.value })}>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select><button className="secondary" onClick={() => saveProduct(editingProduct)}>Guardar</button><button className="secondary" onClick={() => setEditingProduct(null)}>Cancelar</button></div>
                    : <div className="table-actions"><button className="secondary" onClick={() => setEditingProduct({ ...product })}>Editar</button><button className="danger" onClick={() => deleteProduct(product)}>Eliminar</button></div>}</td>}
                </tr>)}
                {!catalogPageData.items.length && <tr><td colSpan={canManageProducts(role) ? 7 : canCreateSales(role) ? 6 : 5} className="muted">No hay productos para mostrar.</td></tr>}
              </tbody></table></div>}
              {!loading && catalogView === "cards" && <div className="product-card-grid">{catalogPageData.items.map((product) => <article className="product-card" key={product.id}>
                <div><strong>{product.nombre}</strong><span className="muted">{product.sku} · {product.categoria || "Abarrotes"}</span></div>
                <div className="card-stock"><strong>{displayCurrency(product.precio)}</strong>{(() => { const stock = stockPresentation(product.stock); return <span className={`stock-chip ${stock.className}`}>{stock.label} · {product.stock}</span>; })()}</div>
                {canCreateSales(role) && <button className="primary add-button" disabled={Number(product.stock) <= 0 || (cart[product.id] || 0) >= Number(product.stock)} onClick={() => addToCart(product)}>+ Agregar</button>}
                {canManageProducts(role) && <div className="table-actions"><button className="secondary" onClick={() => setEditingProduct({ ...product })}>Editar</button><button className="danger" onClick={() => deleteProduct(product)}>Eliminar</button></div>}
              </article>)}</div>}
              <div className="pagination"><span>Mostrando {filteredProducts.length ? catalogPageData.start + 1 : 0}-{catalogPageData.end} de {filteredProducts.length}</span><div><button className="secondary" disabled={catalogPageData.page <= 1} onClick={() => setCatalogPage((page) => page - 1)}>Anterior</button><button className="secondary" disabled={catalogPageData.page >= catalogPageData.pageCount} onClick={() => setCatalogPage((page) => page + 1)}>Siguiente</button></div></div>
            </div>
            {canCreateSales(role) && activeView === "pos" && <aside className={`sale-ticket ${ticketOpen ? "open" : "closed"}`}><div className="ticket-heading"><div><p className="eyebrow">TICKET</p><h3>Venta actual</h3></div><button type="button" className="ticket-toggle" aria-expanded={ticketOpen} aria-label={ticketOpen ? "Cerrar ticket" : "Abrir ticket"} onClick={() => setTicketOpen((open) => !open)}>{ticketOpen ? "⌄" : "⌃"}</button></div>
              {ticketOpen && <div className="ticket-content">
              {Object.entries(cart).length ? Object.entries(cart).map(([productId, quantity]) => {
                const product = products.find((item) => item.id === productId);
                if (!product) return null;
                return <div className="ticket-item" key={productId}><div><strong>{product.nombre}</strong><span>{displayCurrency(product.precio)} c/u</span></div><div className="ticket-controls"><button aria-label={`Reducir ${product.nombre}`} onClick={() => changeCartQuantity(product, quantity - 1)}>−</button><span>{quantity}</span><button aria-label={`Aumentar ${product.nombre}`} disabled={quantity >= Number(product.stock)} onClick={() => changeCartQuantity(product, quantity + 1)}>+</button></div><div className="ticket-subtotal"><strong>{displayCurrency(product.precio * quantity)}</strong><button className="text-danger" onClick={() => removeFromCart(productId)}>Quitar</button></div></div>;
              }) : <p className="muted">Agrega productos al ticket.</p>}
              <div className="ticket-total"><span>Total</span><strong>{displayCurrency(total)}</strong></div>
              <button className="primary full" disabled={!total || saleLoading} onClick={submitSale}>{saleLoading ? "Registrando..." : "Registrar venta"}</button>
              </div>}
            </aside>}
          </div>
          {canManageProducts(role) && <details className="form-disclosure"><summary>Agregar producto</summary><form className="product-form" onSubmit={createProduct}>
            <label>Nombre<input required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label>
            <label>SKU<input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label>
            <label>Precio<input type="number" min="0" step="0.01" required value={form.precio} onChange={(e) => setForm({ ...form, precio: e.target.value })} /></label>
            <label>Stock inicial<input type="number" min="0" required value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></label>
            <label>Categoría<select required value={form.categoria_id} onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}><option value="">Selecciona una categoría</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
            <label>Proveedor<select required value={form.proveedor_id} onChange={(e) => setForm({ ...form, proveedor_id: e.target.value })}><option value="">Selecciona un proveedor</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
            <button className="primary">Guardar producto</button>
          </form></details>}
        </section>
        )}
        {activeView === "services" && (
        <div id="services-section" className="grid-two">
          <section className="panel collapsible-card"><button className="collapse-heading" aria-expanded={!!openSections.exchange} onClick={() => toggleSection("exchange")}><div><p className="eyebrow">SERVICIO EXTERNO</p><h2>Tipo de cambio</h2></div><span className={openSections.exchange ? "arrow open" : "arrow"}>⌄</span></button>
            {openSections.exchange && <>
            {exchangeLoading && <div className="skeleton-row" />}
            {rates && <><div className="rates">{[["MXN", 1], ["USD", rates.rates?.USD], ["EUR", rates.rates?.EUR]].map(([rateCurrency, value]) => <div key={rateCurrency}><span>{rateCurrency}</span><strong>{rateCurrency === "MXN" ? "1.0000" : Number(value).toFixed(4)}</strong></div>)}</div><p className="muted">Fecha de cotización: {rates.date}</p></>}
            {!rates && !exchangeLoading && <p className="muted">Tipo de cambio no disponible.</p>}
            </>}
          </section>
          <section className="panel weather-card collapsible-card"><button className="collapse-heading" aria-expanded={!!openSections.weather} onClick={() => toggleSection("weather")}><div><p className="eyebrow">SERVICIO EXTERNO</p><h2>Clima</h2></div><span className={openSections.weather ? "arrow open" : "arrow"}>⌄</span></button>
            {openSections.weather && <><div className="section-heading"><button className="secondary" onClick={() => {
            if (navigator.geolocation) navigator.geolocation.getCurrentPosition(
              (position) => loadWeather(position.coords.latitude, position.coords.longitude),
              () => loadWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro")
            ); else loadWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro");
          }}>Actualizar</button></div>
            {weather?.current ? (() => {
              const [condition, icon] = weatherPresentation(weather.current.weather_code);
              return <div className="weather-reading"><span className="weather-icon" aria-hidden="true">{icon}</span><div><strong>{Number(weather.current.temperature_2m).toFixed(1)}°C</strong><span>{condition} · Humedad {weather.current.relative_humidity_2m}%</span><small>{weatherLocation}</small>{weatherNotice && <em>{weatherNotice}</em>}<small>Actualización: {weatherUpdated?.toLocaleTimeString("es-MX")}</small></div></div>;
            })() : <div className="skeleton-row" />}
            </>}
          </section>
        </div>
        )}
        {activeView === "assistant" && canCreateSales(role) && <section id="assistant-section" className="panel"><div className="section-heading"><div><p className="eyebrow">ASISTENTE IA</p><h2>Asistente de ventas inteligente</h2></div></div>
          <div className="chat-box">
            {chatMessages.map((msg, idx) => (
              <div key={idx} className={`chat-bubble ${msg.role} ${msg.model === "error" ? "error" : ""}`}>
                <strong>{msg.role === "user" ? "Tú" : `Asistente (${msg.model || "IA"})`}</strong>
                {msg.role === "assistant" ? <AssistantAnswer text={msg.text} /> : <p>{msg.text}</p>}
              </div>
            ))}
            {chatLoading && <div className="chat-bubble assistant"><p className="muted" role="status">Consultando…</p></div>}
          </div>
          <form className="search-row" onSubmit={askAssistant}><input placeholder="Ej. ¿Qué puedo vender con el café?" value={chatText} onChange={(e) => setChatText(e.target.value)} required /><button className="primary" disabled={chatLoading}>{chatLoading ? "Consultando…" : "Preguntar"}</button></form>
          {chatLoading && <p className="muted" role="status" aria-live="polite">Consultando…</p>}
        </section>}
        {activeView === "assistant" && role === "Administrador" && <section className="panel collapsible-card"><button className="collapse-heading" aria-expanded={!!openSections.forecast} onClick={() => toggleSection("forecast")}><div><p className="eyebrow">AGENTE PREDICTIVO</p><h2>Reabasto recomendado</h2></div><span className={openSections.forecast ? "arrow open" : "arrow"}>⌄</span></button>
          {openSections.forecast && <><div className="section-heading"><button className="secondary" onClick={loadForecast}>Analizar demanda</button></div>
          <div className="forecast-list">{forecast.map((item) => <div className="forecast-row" key={item.producto_id}><div><strong>{item.nombre}</strong><span>{item.unidades_vendidas} unidades en 30 días · {item.dias_hasta_agotarse ?? "—"} días de stock</span></div><div className="bar-track"><span style={{ width: `${Math.min(100, 100 / Math.max(1, item.dias_hasta_agotarse || 1))}%` }} /></div><em>{item.recomendacion}</em></div>)}{!forecast.length && <p className="muted">Ejecuta el análisis para ver riesgo de agotamiento.</p>}</div>
          </>}
        </section>}
        {activeView === "sales" && <section id="history-section" className="panel collapsible-card"><button className="collapse-heading" aria-expanded={!!openSections.history} onClick={() => toggleSection("history")}><div><p className="eyebrow">HISTORIAL</p><h2>Ventas recientes</h2></div><span className={openSections.history ? "arrow open" : "arrow"}>⌄</span></button>
          {openSections.history && <><div className="section-heading"><button className="secondary" onClick={loadSales}>Actualizar</button></div>
          <div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Vendedor</th><th>Artículos</th><th>Total</th><th>Estado</th></tr></thead><tbody>{sales.map((sale) => <tr key={sale.id}><td>{formatMexicoDate(sale.fecha)}</td><td>{sale.vendedor_nombre || users.find(u => u.id === sale.vendedor_id)?.nombre || "Vendedor no disponible"}</td><td>{sale.items.map((item) => `${item.nombre} × ${item.cantidad}`).join(", ")}</td><td>{displayCurrency(sale.total)}</td><td>{sale.estado}</td></tr>)}{!sales.length && <tr><td colSpan="5" className="muted">Aún no hay ventas.</td></tr>}</tbody></table></div>
          </>}
        </section>}
        {activeView === "users" && role === "Administrador" && <section id="users-section" className="panel collapsible-card"><button className="collapse-heading" aria-expanded={!!openSections.admin} onClick={() => toggleSection("admin")}><div><p className="eyebrow">ADMINISTRACIÓN</p><h2>Usuarios y roles</h2></div><span className={openSections.admin ? "arrow open" : "arrow"}>⌄</span></button>
          {openSections.admin && <>
          <form className="product-form" onSubmit={createUser}><input placeholder="Nombre" required value={newUser.nombre} onChange={(e) => setNewUser({ ...newUser, nombre: e.target.value })} /><input type="email" placeholder="Correo" required value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} /><input type="password" placeholder="Contraseña (mín. 10)" minLength="10" required value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} /><select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}><option value="Administrador">Administrador</option><option value="Vendedor">Vendedor</option><option value="Consultor">Consultor</option></select><button className="primary">Crear usuario</button></form>
          <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Acción</th></tr></thead><tbody>{users.map((item) => <tr key={item.id}><td>{item.nombre}</td><td>{item.email}</td><td><select value={item.role} onChange={(e) => changeUserRole(item, e.target.value)}><option>Administrador</option><option>Vendedor</option><option>Consultor</option></select></td><td><button className="danger" onClick={() => deleteUser(item)}>Eliminar</button></td></tr>)}</tbody></table></div>
          </>}
        </section>}
        {activeView === "reports" && canSeeReports(role) && <section id="reports-section" className="panel"><div><p className="eyebrow">CONSULTAS AVANZADAS</p><h2>Reportes</h2></div>
          <div className="report-filters"><input aria-label="Desde" type="datetime-local" value={reportFilters.desde} onChange={(e) => setReportFilters({ ...reportFilters, desde: e.target.value })} /><input aria-label="Hasta" type="datetime-local" value={reportFilters.hasta} onChange={(e) => setReportFilters({ ...reportFilters, hasta: e.target.value })} /><select aria-label="Vendedor" value={reportFilters.vendedor_id} onChange={(e) => setReportFilters({ ...reportFilters, vendedor_id: e.target.value })}><option value="">Todos los vendedores</option>{users.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select><select aria-label="Categoría" value={reportFilters.categoria_id} onChange={(e) => setReportFilters({ ...reportFilters, categoria_id: e.target.value })}><option value="">Todas las categorías</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select><select aria-label="Producto" value={reportFilters.producto_id} onChange={(e) => setReportFilters({ ...reportFilters, producto_id: e.target.value })}><option value="">Todos los productos</option>{products.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></div>
          <div className="report-actions">{["sales", "inventory", "top-products", "sales-by-vendor"].map((kind) => <div key={kind}><span>{kind === "sales" ? "Ventas por periodo" : kind === "inventory" ? "Stock bajo" : kind === "top-products" ? "Top productos" : "Ventas por vendedor"}</span><button className="secondary" disabled={!!reportBusy} onClick={() => downloadReport("pdf", kind)}>{reportBusy === `${kind}-pdf` ? "Generando…" : "PDF"}</button><button className="secondary" disabled={!!reportBusy} onClick={() => downloadReport("xlsx", kind)}>{reportBusy === `${kind}-xlsx` ? "Generando…" : "Excel"}</button></div>)}</div>
        </section>}
        {activeView === "help" && <section id="help" className="panel"><p className="eyebrow">AYUDA / DEFENSA</p><h2>Operación y arquitectura</h2><p className="muted">Consulta la guía de defensa, documentación SOA, modelos de datos y pruebas en la carpeta docs/ del repositorio.</p><div className="notice">Atajos: usa Tab para navegar, Enter para activar controles y Esc para cerrar confirmaciones del navegador.</div></section>}
      </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
