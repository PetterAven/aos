import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import * as Location from "expo-location";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";

const PRODUCTS_API = process.env.EXPO_PUBLIC_PRODUCTS_API_URL || "";
const SALES_API = process.env.EXPO_PUBLIC_SALES_API_URL || "";
type Role = "Administrador" | "Vendedor" | "Consultor";
type User = { id: string; nombre: string; email: string; role: Role };
type DashboardTab = "inicio" | "catalogo" | "escanear" | "ventas" | "asistente" | "reportes" | "admin";
type Product = { id: string; nombre: string; sku: string; precio: number; stock: number; categoria_id: string; proveedor_id: string; categoria?: string };
type Sale = { id: string; fecha: string; total: number; vendedor_id: string; vendedor_nombre?: string; estado: string; items: { nombre: string; cantidad: number }[] };
type Session = { access_token: string; user: User };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function apiErrorMessage(body: unknown, status: number): string {
  if (!isRecord(body)) return `Error HTTP ${status}`;
  const detail = body.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .filter(isRecord)
      .map((item) => item.msg)
      .filter((message): message is string => typeof message === "string");
    if (messages.length) return messages.join("; ");
  }
  if (typeof body.error === "string") return body.error;
  return `Error HTTP ${status}`;
}

async function listAllProducts(token: string): Promise<Product[]> {
  const products: Product[] = [];
  let offset = 0;
  while (true) {
    const page = await request<{ data: Product[] }>(
      PRODUCTS_API,
      `/api/products?limit=100&offset=${offset}`,
      token,
    );
    products.push(...page.data);
    if (page.data.length < 100) return products;
    offset += page.data.length;
  }
}

async function request<T>(base: string, path: string, token?: string, init: RequestInit = {}): Promise<T> {
  if (!base) throw new Error("Configura la URL del backend en las variables EXPO_PUBLIC_*.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch (issue) {
    if (issue instanceof Error && issue.name === "AbortError") {
      throw new Error("La solicitud tardó demasiado (timeout de 25s).");
    }
    throw issue;
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(apiErrorMessage(body, response.status));
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

function Button({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <TouchableOpacity disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondaryButton, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
    </TouchableOpacity>
  );
}

function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor="#8495a2" {...props} style={[styles.input, props.style]} />;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginValidation, setLoginValidation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sales, setSales] = useState<Sale[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [forecast, setForecast] = useState<any[]>([]);
  const [exchange, setExchange] = useState<{ rates: Record<string, number>; date: string } | null>(null);
  const [exchangeLoading, setExchangeLoading] = useState(false);
  const [weather, setWeather] = useState<any>(null);
  const [weatherNotice, setWeatherNotice] = useState("");
  const [weatherLocation, setWeatherLocation] = useState("");
  const [weatherUpdated, setWeatherUpdated] = useState<Date | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannedProduct, setScannedProduct] = useState<Product | null>(null);
  const [scanQuantity, setScanQuantity] = useState(1);
  const [scanMessage, setScanMessage] = useState("");
  const [scanPaused, setScanPaused] = useState(false);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const [question, setQuestion] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; text: string; model?: string }[]>([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [productDraft, setProductDraft] = useState({ nombre: "", sku: "", precio: "", stock: "", categoria_id: "", proveedor_id: "" });
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [userDraft, setUserDraft] = useState({ nombre: "", email: "", password: "", role: "Vendedor" as Role });
  const [view, setView] = useState<DashboardTab>("inicio");
  const [currency, setCurrency] = useState<"MXN" | "USD" | "EUR">("MXN");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [catalogSort, setCatalogSort] = useState<"name" | "price" | "stock">("name");
  const [catalogPage, setCatalogPage] = useState(1);
  const [ticketOpen, setTicketOpen] = useState(false);
  const ticketAnimation = useRef(new Animated.Value(0)).current;
  const token = session?.access_token;
  const role = session?.user.role;
  const total = useMemo(() => Object.entries(cart).reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return sum + Number(product?.precio || 0) * quantity;
  }, 0), [cart, products]);
  const catalogCategories = useMemo(
    () => Array.from(new Set(products.map((product) => product.categoria).filter((category): category is string => typeof category === "string"))),
    [products]
  );
  const filteredCatalog = useMemo(() => {
    const search = catalogSearch.trim().toLocaleLowerCase("es");
    const filtered = products.filter((product) => {
      if (catalogCategory && product.categoria !== catalogCategory) return false;
      if (lowStockOnly && !(Number(product.stock) < 10)) return false;
      if (!search) return true;
      return `${product.nombre} ${product.sku}`.toLocaleLowerCase("es").includes(search);
    });
    return [...filtered].sort((left, right) => {
      if (catalogSort === "price") return Number(left.precio) - Number(right.precio);
      if (catalogSort === "stock") return Number(left.stock) - Number(right.stock);
      return left.nombre.localeCompare(right.nombre, "es", { sensitivity: "base" });
    });
  }, [products, catalogSearch, catalogCategory, lowStockOnly, catalogSort]);
  const catalogPageData = useMemo(() => {
    const pageCount = Math.max(1, Math.ceil(filteredCatalog.length / 15));
    const safePage = Math.min(Math.max(1, catalogPage), pageCount);
    const start = (safePage - 1) * 15;
    return { page: safePage, pageCount, start, end: Math.min(start + 15, filteredCatalog.length), items: filteredCatalog.slice(start, start + 15) };
  }, [filteredCatalog, catalogPage]);
  const tabs: DashboardTab[] = ["inicio", "catalogo", "escanear", "ventas", "asistente"];
  if (role === "Administrador" || role === "Consultor") tabs.push("reportes");
  if (role === "Administrador") tabs.push("admin");
  const exchangeRate = currency === "MXN" ? 1 : exchange?.rates[currency];
  const displayPrice = (value: number) => exchangeRate
    ? new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(value * exchangeRate)
    : currency === "MXN" ? formatPrice(value) : "Tipo de cambio sin datos";

  async function login() {
    setLoginValidation("");
    if (!email.trim()) {
      setLoginValidation("Ingresa tu correo electrónico.");
      return;
    }
    if (!password) {
      setLoginValidation("Ingresa tu contraseña.");
      return;
    }
    setLoading(true); setError("");
    try {
      const result = await request<any>(SALES_API, "/api/auth/login", undefined, {
        method: "POST", body: JSON.stringify({ email, password }),
      });
      setSession(result);
    } catch (issue) { setError((issue as Error).message); }
    finally { setLoading(false); }
  }

  async function refresh() {
    if (!token) return;
    setLoading(true); setError("");
    try {
      const [catalog, saleData] = await Promise.all([
        listAllProducts(token),
        request<{ data: Sale[] }>(SALES_API, "/api/sales?limit=100", token),
      ]);
      setProducts(catalog); setSales(saleData.data);
      if (role === "Administrador") {
        const userData = await request<{ data: User[] }>(SALES_API, "/api/users", token);
        setUsers(userData.data);
      }
    } catch (issue) { setError((issue as Error).message); }
    finally { setLoading(false); }
  }

  useEffect(() => { refresh(); }, [token]);
  useEffect(() => {
    if (!token) return;
    getExchange();
  }, [token]);
  useEffect(() => {
    Animated.timing(ticketAnimation, {
      toValue: ticketOpen ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [ticketOpen, ticketAnimation]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    async function refreshWeather() {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        let granted = permission.granted;
        if (!granted) {
          const requested = await Location.requestForegroundPermissionsAsync();
          granted = requested.granted;
        }
        if (!granted) {
          if (active) await getWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro");
          return;
        }
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (active) await getWeather(position.coords.latitude, position.coords.longitude);
      } catch {
        if (active) await getWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro");
      }
    }
    refreshWeather();
    const interval = setInterval(refreshWeather, 10 * 60 * 1000);
    return () => { active = false; clearInterval(interval); };
  }, [token]);

  function addToCart(product: Product) {
    const quantity = cart[product.id] || 0;
    if (quantity >= Number(product.stock)) {
      setError(`Solo hay ${Number(product.stock)} unidades de ${product.nombre}.`);
      return;
    }
    setCart({ ...cart, [product.id]: quantity + 1 });
  }

  function changeCartQuantity(product: Product, quantity: number) {
    if (quantity <= 0) {
      const next = { ...cart };
      delete next[product.id];
      setCart(next);
      return;
    }
    if (quantity > Number(product.stock)) {
      setError(`Solo hay ${Number(product.stock)} unidades de ${product.nombre}.`);
      return;
    }
    setCart({ ...cart, [product.id]: quantity });
  }

  async function submitSale() {
    const items = Object.entries(cart).filter(([, quantity]) => quantity > 0).map(([producto_id, cantidad]) => ({ producto_id, cantidad }));
    try {
      await request(SALES_API, "/api/sales", token, { method: "POST", body: JSON.stringify({ items }) });
      setCart({}); Alert.alert("Venta registrada", "El inventario se descontó de forma atómica."); await refresh();
    } catch (issue) {
      const err = issue as Error & { status?: number };
      if (err.message.toLocaleLowerCase().includes("stock insuficiente")) {
        const insufficient = items
          .map((item) => products.find((product) => product.id === item.producto_id))
          .find((product) => product && (cart[product.id] || 0) > Number(product.stock));
        setError(insufficient
          ? `Solo hay ${Number(insufficient.stock)} unidades de ${insufficient.nombre}.`
          : "El stock cambió antes de registrar la venta. Revisa las unidades disponibles.");
      } else {
        setError(err.message);
      }
    }
  }

  async function saveProduct() {
    try {
      const payload = { ...productDraft, precio: Number(productDraft.precio), stock: Number(productDraft.stock) };
      await request(PRODUCTS_API, editingProduct ? `/api/products/${editingProduct}` : "/api/products", token, {
        method: editingProduct ? "PATCH" : "POST", body: JSON.stringify(payload),
      });
      setEditingProduct(null); setProductDraft({ nombre: "", sku: "", precio: "", stock: "", categoria_id: "", proveedor_id: "" });
      await refresh();
    } catch (issue) { setError((issue as Error).message); }
  }

  async function deleteProduct(product: Product) {
    Alert.alert("Eliminar producto", `¿Eliminar ${product.nombre}?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: async () => {
        try { await request(PRODUCTS_API, `/api/products/${product.id}`, token, { method: "DELETE" }); await refresh(); }
        catch (issue) { setError((issue as Error).message); }
      } },
    ]);
  }

  async function createUser() {
    try {
      await request(SALES_API, "/api/users", token, { method: "POST", body: JSON.stringify(userDraft) });
      setUserDraft({ nombre: "", email: "", password: "", role: "Vendedor" }); await refresh();
    } catch (issue) { setError((issue as Error).message); }
  }

  async function roleChange(user: User, nextRole: Role) {
    try {
      await request(SALES_API, `/api/users/${user.id}`, token, { method: "PATCH", body: JSON.stringify({ role: nextRole }) });
      await refresh();
    } catch (issue) { setError((issue as Error).message); }
  }

  async function removeUser(user: User) {
    try { await request(SALES_API, `/api/users/${user.id}`, token, { method: "DELETE" }); await refresh(); }
    catch (issue) { setError((issue as Error).message); }
  }

  async function getExchange() {
    setError(""); setExchangeLoading(true);
    try {
      const params = new URLSearchParams({ amount: "1", base: "MXN" });
      setExchange(await request<{ rates: Record<string, number>; date: string }>(SALES_API, `/api/external/exchange?${params}`, token));
    } catch (issue) { setError((issue as Error).message); }
    finally { setExchangeLoading(false); }
  }

  async function getWeather(latitude: number, longitude: number, notice = "") {
    try {
      const result = await request<any>(SALES_API, `/api/external/weather?latitude=${latitude}&longitude=${longitude}`, token);
      setWeather(result.current);
      setWeatherLocation(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
      setWeatherNotice(notice);
      setWeatherUpdated(new Date());
    } catch (issue) { setError((issue as Error).message); }
  }

  async function lookupScannedSku(sku: string) {
    setScanPaused(true);
    setScanMessage("");
    try {
      const result = await request<{ data: Product }>(PRODUCTS_API, `/api/products/sku/${encodeURIComponent(sku)}`, token);
      setScannedProduct(result.data);
      setScanQuantity(1);
      Vibration.vibrate(80);
    } catch (issue) {
      setScannedProduct(null);
      setScanMessage((issue as Error).message === "Producto no encontrado." ? "Producto no encontrado" : (issue as Error).message);
    }
  }

  function onBarcodeScanned({ data }: { data: string }) {
    const now = Date.now();
    if (scanPaused || (lastScanRef.current.code === data && now - lastScanRef.current.time < 2000)) return;
    lastScanRef.current = { code: data, time: now };
    lookupScannedSku(data);
  }

  function addScannedToCart() {
    if (!scannedProduct) return;
    if (scannedProduct.stock <= 0) {
      setScanMessage("Producto agotado.");
      return;
    }
    setCart((current) => ({
      ...current,
      [scannedProduct.id]: Math.min(scannedProduct.stock, (current[scannedProduct.id] || 0) + scanQuantity),
    }));
    setScanMessage("Producto agregado a la venta.");
  }

  async function ask() {
    if (!question.trim()) return;
    const q = question;
    setQuestion("");
    const nextMsgs = [...chatMessages, { role: "user" as const, text: q }];
    setChatMessages(nextMsgs);
    setError("");
    setAssistantLoading(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);
      const response = await fetch(`${SALES_API}/api/ai/assistant`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message: q }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        const body = await response.json().catch(() => undefined);
        throw new Error(apiErrorMessage(body, response.status));
      }
      const result = await response.json();
      setChatMessages([...nextMsgs, { role: "assistant", text: result.answer, model: result.model || "IA" }]);
    } catch (issue) {
      const errMessage = (issue as Error).name === "AbortError" ? "La solicitud tardó demasiado (timeout de 25s)." : (issue as Error).message;
      setChatMessages([...nextMsgs, { role: "assistant", text: `Error: ${errMessage}`, model: "error" }]);
      setError(errMessage);
    } finally {
      setAssistantLoading(false);
    }
  }

  async function loadForecast() {
    try {
      const result = await request<any>(SALES_API, "/api/ai/replenishment", token);
      setForecast(result.data);
    } catch (issue) { setError((issue as Error).message); }
  }

  async function downloadReport(format: "pdf" | "xlsx", tipo: string) {
    try {
      const response = await fetch(`${SALES_API}/api/reports/overview.${format}?tipo=${tipo}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("No se pudo generar el reporte.");
      const bytes = await response.arrayBuffer();
      const base64 = encode(bytes);
      const extension = format;
      const directory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
      if (!directory) throw new Error("No hay una carpeta local disponible para guardar el reporte.");
      const path = `${directory}omnimex-${tipo}.${extension}`;
      await FileSystem.writeAsStringAsync(path, base64, { encoding: FileSystem.EncodingType.Base64 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path);
      else await Linking.openURL(path);
    } catch (issue) { setError((issue as Error).message); }
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.loginPage}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.loginCard} accessibilityViewIsModal>
          <Text style={styles.brandTitle}>Omnimex</Text>
          <Text style={styles.muted}>Gestión de ventas e inventario</Text>
          <Field placeholder="Correo electrónico" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" value={email} onChangeText={setEmail} />
          <View style={styles.passwordRow}>
            <Field placeholder="Contraseña" secureTextEntry={!showPassword} autoComplete="password" textContentType="password" value={password} onChangeText={setPassword} style={styles.passwordInput} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} onPress={() => setShowPassword((visible) => !visible)} style={styles.passwordToggle}>
              <Text style={styles.passwordToggleText}>{showPassword ? "Ocultar" : "Mostrar"}</Text>
            </TouchableOpacity>
          </View>
          {!!loginValidation && <Text style={styles.error} accessibilityRole="alert">{loginValidation}</Text>}
          {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          <Text style={styles.muted}>Usa la cuenta asignada por tu administrador.</Text>
          <Button title={loading ? "Validando..." : "Entrar"} onPress={login} disabled={loading} />
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}><View><Text style={styles.brandTitle}>Omnimex</Text><Text style={styles.muted}>{session.user.nombre} · {role}</Text></View><Button title="Salir" secondary onPress={() => setSession(null)} /></View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {view === "catalogo" && <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.rowBetween}><Text style={styles.heading}>Productos</Text><View style={styles.row}><Button title={currency} secondary onPress={() => setCurrency(currency === "MXN" ? "USD" : currency === "USD" ? "EUR" : "MXN")} /><Button title={loading ? "Cargando" : "Actualizar"} secondary onPress={refresh} /></View></View>
        <View style={styles.card}>
          <Field placeholder="Buscar por nombre o SKU" value={catalogSearch} onChangeText={(value) => { setCatalogSearch(value); setCatalogPage(1); }} />
          <View style={styles.rowWrap}>
            <TouchableOpacity onPress={() => { setCatalogCategory(""); setCatalogPage(1); }}><Text style={[styles.filterChip, !catalogCategory && styles.filterChipActive]}>{catalogCategory ? "Todas las categorías" : "Todas las categorías"}</Text></TouchableOpacity>
            {catalogCategories.map((category) => <TouchableOpacity key={category} onPress={() => { setCatalogCategory(category); setCatalogPage(1); }}><Text style={[styles.filterChip, catalogCategory === category && styles.filterChipActive]}>{category}</Text></TouchableOpacity>)}
          </View>
          <View style={styles.rowWrap}>
            <TouchableOpacity onPress={() => { setLowStockOnly((value) => !value); setCatalogPage(1); }}><Text style={[styles.filterChip, lowStockOnly && styles.filterChipActive]}>{lowStockOnly ? "✓ Solo stock bajo" : "Solo stock bajo"}</Text></TouchableOpacity>
            {(["name", "price", "stock"] as const).map((sort) => <TouchableOpacity key={sort} onPress={() => setCatalogSort(sort)}><Text style={[styles.filterChip, catalogSort === sort && styles.filterChipActive]}>{sort === "name" ? "Nombre" : sort === "price" ? "Precio" : "Stock"}</Text></TouchableOpacity>)}
          </View>
        </View>
        {loading && <><View style={styles.skeletonCard} /><View style={styles.skeletonCard} /><View style={styles.skeletonCard} /></>}
        {!loading && catalogPageData.items.map((product) => <View key={product.id} style={styles.productCard}>
          <View style={styles.flex}><Text style={styles.productName}>{product.nombre}</Text><Text style={styles.muted}>{product.sku} · {product.categoria || "Abarrotes"}</Text><Text style={[styles.stockChip, product.stock <= 0 ? styles.stockOut : product.stock <= 10 ? styles.stockLow : styles.stockHigh]}>{product.stock <= 0 ? "Agotado" : product.stock <= 10 ? "Stock bajo" : "Stock alto"} · {product.stock}</Text><Text style={styles.price}>{displayPrice(product.precio)}</Text></View>
          {(role === "Vendedor" || role === "Administrador") && <TouchableOpacity activeOpacity={0.72} disabled={product.stock <= 0 || (cart[product.id] || 0) >= product.stock} onPress={() => addToCart(product)}><Text style={[styles.addButton, (product.stock <= 0 || (cart[product.id] || 0) >= product.stock) && styles.disabledText]}>{(cart[product.id] || 0) ? `+ Agregar (${cart[product.id]})` : "+ Agregar"}</Text></TouchableOpacity>}
          {role === "Administrador" && <View style={styles.row}><Button title="Editar" secondary onPress={() => { setEditingProduct(product.id); setProductDraft({ nombre: product.nombre, sku: product.sku, precio: String(product.precio), stock: String(product.stock), categoria_id: product.categoria_id, proveedor_id: product.proveedor_id }); }} /><Button title="Eliminar" secondary onPress={() => deleteProduct(product)} /></View>}
        </View>)}
        <View style={styles.pagination}><Text style={styles.muted}>Mostrando {filteredCatalog.length ? catalogPageData.start + 1 : 0}-{catalogPageData.end} de {filteredCatalog.length}</Text><View style={styles.row}><Button title="Anterior" secondary disabled={catalogPageData.page <= 1} onPress={() => setCatalogPage((page) => page - 1)} /><Button title="Siguiente" secondary disabled={catalogPageData.page >= catalogPageData.pageCount} onPress={() => setCatalogPage((page) => page + 1)} /></View></View>
        {(role === "Administrador" || role === "Vendedor") && <View style={styles.mobileTicket}>
          <TouchableOpacity onPress={() => setTicketOpen((value) => !value)} style={styles.ticketHeader}><Text style={styles.heading}>Venta actual · {displayPrice(total)}</Text><Text style={styles.muted}>{ticketOpen ? "Cerrar" : "Abrir"}</Text></TouchableOpacity>
          {ticketOpen && <Animated.View style={[styles.ticketBody, { opacity: ticketAnimation, transform: [{ translateY: ticketAnimation.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>{Object.entries(cart).map(([productId, quantity]) => {
            const product = products.find((item) => item.id === productId);
            if (!product) return null;
            return <View key={productId} style={styles.ticketItem}><View style={styles.flex}><Text style={styles.productName}>{product.nombre}</Text><Text style={styles.muted}>Subtotal: {displayPrice(product.precio * quantity)}</Text></View><View style={styles.qtyControls}><TouchableOpacity onPress={() => changeCartQuantity(product, quantity - 1)}><Text style={styles.qtyButton}>−</Text></TouchableOpacity><Text style={styles.quantity}>{quantity}</Text><TouchableOpacity disabled={quantity >= product.stock} onPress={() => changeCartQuantity(product, quantity + 1)}><Text style={styles.qtyButton}>+</Text></TouchableOpacity></View><TouchableOpacity onPress={() => changeCartQuantity(product, 0)}><Text style={styles.removeText}>Quitar</Text></TouchableOpacity></View>;
          })}{Object.keys(cart).length === 0 && <Text style={styles.muted}>Agrega productos al ticket.</Text>}<Button title="Registrar venta" onPress={submitSale} disabled={!total} /></Animated.View>}
        </View>}
        {role === "Administrador" && <View style={styles.card}><Text style={styles.heading}>{editingProduct ? "Editar producto" : "Nuevo producto"}</Text>{(["nombre", "sku", "precio", "stock", "categoria_id", "proveedor_id"] as const).map((key) => <Field key={key} placeholder={key} value={productDraft[key]} onChangeText={(value) => setProductDraft({ ...productDraft, [key]: value })} />)}<Button title="Guardar producto" onPress={saveProduct} /></View>}
        <View style={styles.card}><Text style={styles.heading}>Tipo de cambio</Text>{exchangeLoading && <Text style={styles.muted}>Consultando…</Text>}{!!exchange && <><Text style={styles.muted}>MXN 1.0000 · USD {exchange.rates.USD?.toFixed(4)} · EUR {exchange.rates.EUR?.toFixed(4)}</Text><Text style={styles.muted}>Fecha de cotización: {exchange.date}</Text></>}</View>
        <View style={styles.card}><View style={styles.rowBetween}><Text style={styles.heading}>Clima</Text><Button title="Actualizar" secondary onPress={async () => {
          try {
            const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            await getWeather(position.coords.latitude, position.coords.longitude);
          } catch {
            await getWeather(20.5888, -100.3899, "Ubicación no disponible, mostrando Querétaro");
          }
        }} /></View>{!!weather && <><Text style={styles.weatherTemp}>{weatherIcon(weather.weather_code)} {Number(weather.temperature_2m).toFixed(1)}°C</Text><Text style={styles.muted}>{weatherCondition(weather.weather_code)} · Humedad {weather.relative_humidity_2m}% · {weatherLocation}</Text>{!!weatherNotice && <Text style={styles.warning}>{weatherNotice}</Text>}<Text style={styles.muted}>Actualización: {weatherUpdated?.toLocaleTimeString("es-MX")}</Text></>}</View>
      </ScrollView>}
      {view === "inicio" && <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Panel de control</Text>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryCard}><Text style={styles.summaryLabel}>Productos</Text><Text style={styles.summaryValue}>{products.length}</Text></View>
          <View style={styles.summaryCard}><Text style={styles.summaryLabel}>Valor inventario</Text><Text style={styles.summaryValue}>{displayPrice(products.reduce((sum, product) => sum + Number(product.precio) * Number(product.stock), 0))}</Text></View>
          <View style={styles.summaryCard}><Text style={styles.summaryLabel}>Ventas hoy</Text><Text style={styles.summaryValue}>{sales.filter((sale) => new Date(sale.fecha).toDateString() === new Date().toDateString()).length}</Text></View>
          <View style={styles.summaryCard}><Text style={styles.summaryLabel}>Stock bajo</Text><Text style={styles.summaryValue}>{products.filter((product) => product.stock > 0 && product.stock <= 10).length}</Text></View>
        </View>
        <View style={styles.card}><Text style={styles.heading}>Tipo de cambio</Text>{!!exchange && <Text style={styles.muted}>USD {exchange.rates.USD?.toFixed(4)} · EUR {exchange.rates.EUR?.toFixed(4)} · MXN 1.0000</Text>}<Text style={styles.muted}>Cotización: {exchange?.date || "Cargando"}</Text></View>
        <View style={styles.card}><Text style={styles.heading}>Clima</Text>{!!weather ? <><Text style={styles.weatherTemp}>{weatherIcon(weather.weather_code)} {Number(weather.temperature_2m).toFixed(1)}°C</Text><Text style={styles.muted}>{weatherCondition(weather.weather_code)} · Humedad {weather.relative_humidity_2m}% · {weatherLocation}</Text>{!!weatherNotice && <Text style={styles.warning}>{weatherNotice}</Text>}<Text style={styles.muted}>Actualización: {weatherUpdated?.toLocaleTimeString("es-MX")}</Text></> : <Text style={styles.muted}>Consultando ubicación…</Text>}</View>
        <TouchableOpacity style={styles.fab} onPress={() => setView("escanear")}><Text style={styles.fabText}>Escanear</Text></TouchableOpacity>
      </ScrollView>}
      {view === "escanear" && <View style={styles.scanScreen}>
        <Text style={styles.heading}>Escanear producto</Text>
        {!cameraPermission?.granted ? <View style={styles.card}><Text style={styles.productName}>Permiso de cámara necesario</Text><Text style={styles.muted}>Omnimex necesita usar la cámara para leer códigos de producto.</Text><Button title="Permitir cámara" onPress={requestCameraPermission} /><Button title="Abrir ajustes" secondary onPress={() => Linking.openSettings()} /></View> : (
          <>
            {(!scannedProduct && !scanMessage) && <View style={styles.cameraFrame}><CameraView style={StyleSheet.absoluteFillObject} barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "code128", "code39", "qr"] }} onBarcodeScanned={scanPaused ? undefined : onBarcodeScanned} /></View>}
            {scannedProduct ? <View style={styles.card}>
              <Text style={styles.productName}>{scannedProduct.nombre}</Text>
              <Text style={styles.muted}>{scannedProduct.categoria || "Categoría"} · SKU {scannedProduct.sku}</Text>
              <Text style={styles.price}>{displayPrice(scannedProduct.precio)}</Text>
              <Text style={styles.muted}>Stock disponible: {scannedProduct.stock}</Text>
              {(role === "Administrador" || role === "Vendedor") && <View style={styles.row}><TouchableOpacity onPress={() => setScanQuantity((value) => Math.max(1, value - 1))}><Text style={styles.qtyButton}>−</Text></TouchableOpacity><Text style={styles.quantity}>{scanQuantity}</Text><TouchableOpacity onPress={() => setScanQuantity((value) => Math.min(scannedProduct.stock, value + 1))}><Text style={styles.qtyButton}>+</Text></TouchableOpacity></View>}
              {(role === "Administrador" || role === "Vendedor") && <Button title="Agregar a la venta" onPress={addScannedToCart} />}
            </View> : !!scanMessage && <View style={styles.card}><Text style={styles.error}>{scanMessage}</Text></View>}
            <Button title="Escanear otro" secondary onPress={() => { setScannedProduct(null); setScanMessage(""); setScanPaused(false); }} />
          </>
        )}
      </View>}
      {view === "asistente" && (role === "Administrador" || role === "Vendedor") && <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Asistente de ventas inteligente</Text>
        <View style={styles.card}>
          {chatMessages.map((msg, i) => <View key={i} style={[styles.chatBubble, msg.role === "user" ? styles.chatUser : styles.chatAssistant, msg.model === "error" && styles.chatError]}><Text style={styles.chatSender}>{msg.role === "user" ? "Tú" : `Asistente (${msg.model || "IA"})`}</Text><Text style={styles.chatText}>{msg.text}</Text></View>)}
          {assistantLoading && <View style={[styles.chatBubble, styles.chatAssistant]}><Text style={styles.muted}>Consultando…</Text></View>}
          <Field placeholder="¿Qué producto combina con el café?" value={question} onChangeText={setQuestion} />
          <Button title={assistantLoading ? "Consultando…" : "Preguntar"} onPress={ask} disabled={assistantLoading} />
        </View>
      </ScrollView>}
      {view === "ventas" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Ventas recientes</Text>{sales.map((sale: any) => <View key={sale.id} style={styles.card}><Text style={styles.productName}>{formatPrice(sale.total)} · {sale.estado}</Text><Text style={styles.muted}>{new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" }).format(new Date(sale.fecha))} · Vendedor: {sale.vendedor_nombre || users.find((u: any) => u.id === sale.vendedor_id)?.nombre || "No disponible"}</Text><Text style={styles.muted}>{sale.items.map((item: any) => `${item.nombre} ×${item.cantidad}`).join(", ")}</Text></View>)}</ScrollView>}
      {view === "reportes" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Reportes PDF y Excel</Text>{["sales", "inventory", "top-products", "sales-by-vendor"].map((kind) => <View key={kind} style={styles.card}><Text style={styles.productName}>{kind}</Text><View style={styles.row}><Button title="PDF" onPress={() => downloadReport("pdf", kind)} /><Button title="Excel" secondary onPress={() => downloadReport("xlsx", kind)} /></View></View>)}</ScrollView>}
      {view === "admin" && role === "Administrador" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Administración</Text>
        <View style={styles.card}><Text style={styles.productName}>Usuarios y roles</Text>{(["nombre", "email", "password", "role"] as const).map((key) => <Field key={key} placeholder={key} secureTextEntry={key === "password"} value={userDraft[key]} onChangeText={(value) => setUserDraft({ ...userDraft, [key]: value } as typeof userDraft)} />)}<Button title="Crear usuario" onPress={createUser} />
          {users.map((item) => <View key={item.id} style={styles.userRow}><Text style={styles.flex}>{item.nombre} · {item.email} · {item.role}</Text><Button title="Cambiar rol" secondary onPress={() => roleChange(item, item.role === "Administrador" ? "Vendedor" : item.role === "Vendedor" ? "Consultor" : "Administrador")} /><Button title="Eliminar" secondary onPress={() => removeUser(item)} /></View>)}
        </View>
        <View style={styles.card}><Text style={styles.productName}>Predicción y reabasto</Text><Button title="Analizar demanda" onPress={loadForecast} />{forecast.map((item) => <View key={item.producto_id} style={styles.forecast}><Text style={styles.productName}>{item.nombre}</Text><Text style={styles.muted}>{item.dias_hasta_agotarse} días de stock · {item.recomendacion}</Text><View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, 100 / Math.max(1, item.dias_hasta_agotarse || 1))}%` }]} /></View></View>)}</View>
      </ScrollView>}
      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const labels: Record<DashboardTab, string> = { inicio: "Inicio", catalogo: "Productos", escanear: "Escanear", ventas: "Ventas", asistente: "Asistente", reportes: "Reportes", admin: "Admin" };
          return <TouchableOpacity key={tab} onPress={() => setView(tab)} style={[styles.tab, view === tab && styles.activeTab]}><Text style={[styles.tabText, view === tab && styles.activeTabText]}>{labels[tab]}</Text></TouchableOpacity>;
        })}
      </View>
    </SafeAreaView>
  );
}

function weatherCondition(code: number | undefined) {
  if (code === 0) return "Despejado";
  if (code === 1 || code === 2) return "Parcialmente nublado";
  if (code === 3) return "Nublado";
  if (code === 45 || code === 48) return "Neblina";
  if (code !== undefined && [51,53,55,56,57,61,63,65,80,81,82].includes(code)) return "Lluvia";
  if (code !== undefined && [71,73,75,77,85,86].includes(code)) return "Nieve";
  if (code !== undefined && [95,96,99].includes(code)) return "Tormenta";
  return "Clima disponible";
}

function weatherIcon(code: number | undefined) {
  if (code === 0) return "☀";
  if (code === 1 || code === 2) return "🌤";
  if (code === 3) return "☁";
  if (code === 45 || code === 48) return "🌫";
  if (code !== undefined && [51,53,55,56,57,61,63,65,80,81,82].includes(code)) return "🌧";
  if (code !== undefined && [71,73,75,77,85,86].includes(code)) return "❄";
  if (code !== undefined && [95,96,99].includes(code)) return "⛈";
  return "🌡";
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value || 0);
}

function encode(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  bytes.forEach((value) => { binary += String.fromCharCode(value); });
  return btoa(binary);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f2f6f9" },
  loginPage: { flex: 1, justifyContent: "center", padding: 22, backgroundColor: "#f2f6f9" },
  loginCard: { backgroundColor: "white", borderRadius: 18, padding: 24, gap: 14, elevation: 3 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16, backgroundColor: "white" },
  brandTitle: { fontSize: 24, fontWeight: "800", color: "#153a5b" },
  muted: { color: "#718493", fontSize: 13, marginTop: 4 },
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  heading: { fontSize: 21, fontWeight: "800", color: "#173a54", marginVertical: 4 },
  tabs: { flexDirection: "row", backgroundColor: "white", justifyContent: "space-around", paddingVertical: 9 },
  tab: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8 },
  activeTab: { backgroundColor: "#e5f1f7" },
  tabText: { color: "#607789", textTransform: "capitalize", fontWeight: "600" },
  activeTabText: { color: "#153a5b" },
  stockChip: { alignSelf: "flex-start", marginTop: 5, borderRadius: 999, overflow: "hidden", paddingHorizontal: 8, paddingVertical: 4, fontSize: 11, fontWeight: "800" },
  stockHigh: { backgroundColor: "#e7f6ed", color: "#237148" },
  stockLow: { backgroundColor: "#fff2df", color: "#9c5e08" },
  stockOut: { backgroundColor: "#fff0ef", color: "#9f3232" },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  summaryCard: { width: "48%", backgroundColor: "white", borderRadius: 12, padding: 14, gap: 5, elevation: 2 },
  summaryLabel: { color: "#718493", fontSize: 11, fontWeight: "700" },
  summaryValue: { color: "#14385C", fontSize: 18, fontWeight: "800" },
  weatherTemp: { color: "#14385C", fontSize: 28, fontWeight: "800" },
  warning: { color: "#9c5e08", backgroundColor: "#fff2df", padding: 8, borderRadius: 8, fontSize: 12 },
  fab: { position: "absolute", right: 18, bottom: 18, backgroundColor: "#14385C", borderRadius: 999, paddingHorizontal: 18, paddingVertical: 14, elevation: 5 },
  fabText: { color: "white", fontWeight: "800" },
  scanScreen: { flex: 1, padding: 16, gap: 12, backgroundColor: "#f2f6f9" },
  cameraFrame: { height: 360, overflow: "hidden", borderRadius: 16, backgroundColor: "#14385C" },
  productCard: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", backgroundColor: "white", padding: 14, borderRadius: 12, gap: 8, elevation: 2 },
  productName: { fontSize: 15, fontWeight: "700", color: "#1c3548" },
  price: { color: "#1b668c", fontWeight: "800", marginTop: 6 },
  flex: { flex: 1 },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 11 },
  qtyButton: { backgroundColor: "#e9f2f7", overflow: "hidden", borderRadius: 9, width: 44, height: 44, textAlign: "center", textAlignVertical: "center", lineHeight: 40, color: "#153a5b", fontSize: 21, fontWeight: "800" },
  quantity: { fontWeight: "700" },
  card: { backgroundColor: "white", borderRadius: 12, padding: 15, gap: 10 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filterChip: { backgroundColor: "#e8f0f5", color: "#153a5b", borderRadius: 999, overflow: "hidden", paddingHorizontal: 9, paddingVertical: 7, fontSize: 11, fontWeight: "700" },
  filterChipActive: { backgroundColor: "#14385C", color: "white" },
  addButton: { backgroundColor: "#14385C", color: "white", borderRadius: 8, overflow: "hidden", paddingHorizontal: 11, paddingVertical: 10, fontWeight: "800", fontSize: 12, elevation: 3, shadowColor: "#14385C", shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  disabledText: { opacity: 0.5 },
  pagination: { alignItems: "center", gap: 8, paddingVertical: 8 },
  skeletonCard: { height: 96, borderRadius: 12, backgroundColor: "#e7eef3" },
  mobileTicket: { position: "absolute", left: 8, right: 8, bottom: 8, backgroundColor: "white", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, elevation: 10, maxHeight: "58%", borderWidth: 1, borderColor: "#dfeaf0", shadowColor: "#14385C", shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } },
  ticketHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 48, borderBottomWidth: 1, borderBottomColor: "#edf2f5" },
  ticketBody: { gap: 8, maxHeight: 330, paddingTop: 4 },
  ticketItem: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: "#edf2f5", paddingTop: 8 },
  removeText: { color: "#9f3232", fontWeight: "700", fontSize: 12 },
  input: { borderWidth: 1, borderColor: "#d5e0e7", borderRadius: 8, backgroundColor: "white", paddingHorizontal: 12, paddingVertical: 11, color: "#173a54" },
  passwordRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  passwordInput: { flex: 1 },
  passwordToggle: { minWidth: 72, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: "#e8f0f5" },
  passwordToggleText: { color: "#153a5b", fontWeight: "700", fontSize: 12 },
  button: { backgroundColor: "#153a5b", paddingVertical: 11, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  secondaryButton: { backgroundColor: "#e8f0f5" },
  buttonText: { color: "white", fontWeight: "700", fontSize: 13 },
  secondaryText: { color: "#153a5b" },
  disabled: { opacity: 0.5 },
  error: { color: "#9f3232", backgroundColor: "#fff0ef", padding: 10, borderRadius: 8 },
  answer: { color: "#245e7b", lineHeight: 20, backgroundColor: "#eff7fa", padding: 12, borderRadius: 8 },
  chatBubble: { backgroundColor: "#eef6fa", padding: 10, borderRadius: 8, marginVertical: 4, gap: 4 },
  chatUser: { backgroundColor: "#e8f0f5", alignSelf: "flex-end" },
  chatAssistant: { backgroundColor: "#eef6fa", alignSelf: "flex-start", borderLeftWidth: 3, borderLeftColor: "#3481aa" },
  chatError: { backgroundColor: "#fff0ef", borderLeftColor: "#9f3232" },
  chatSender: { fontSize: 10, fontWeight: "700", color: "#50687a", textTransform: "uppercase" },
  chatText: { color: "#172d40", fontSize: 13, lineHeight: 18 },
  row: { flexDirection: "row", gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  userRow: { flexDirection: "row", gap: 6, alignItems: "center", borderTopWidth: 1, borderTopColor: "#edf2f5", paddingTop: 9 },
  forecast: { borderTopWidth: 1, borderTopColor: "#edf2f5", paddingTop: 8 },
  bar: { height: 7, backgroundColor: "#edf2f5", borderRadius: 9, marginTop: 8, overflow: "hidden" },
  barFill: { backgroundColor: "#edab5c", height: "100%" },
});
