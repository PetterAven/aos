import React, { useEffect, useMemo, useState } from "react";
import {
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
  View,
} from "react-native";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";

const PRODUCTS_API = process.env.EXPO_PUBLIC_PRODUCTS_API_URL || "";
const SALES_API = process.env.EXPO_PUBLIC_SALES_API_URL || "";
type Role = "Administrador" | "Vendedor" | "Consultor";
type User = { id: string; nombre: string; email: string; role: Role };
type DashboardTab = "catalogo" | "ventas" | "reportes" | "admin";
type Product = { id: string; nombre: string; sku: string; precio: number; stock: number; categoria_id: string; proveedor_id: string; categoria?: string };
type Sale = { id: string; fecha: string; total: number; vendedor_id: string; estado: string; items: { nombre: string; cantidad: number }[] };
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
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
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
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [question, setQuestion] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "assistant"; text: string; model?: string }[]>([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [productDraft, setProductDraft] = useState({ nombre: "", sku: "", precio: "", stock: "", categoria_id: "", proveedor_id: "" });
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [userDraft, setUserDraft] = useState({ nombre: "", email: "", password: "", role: "Vendedor" as Role });
  const [view, setView] = useState<"catalogo" | "ventas" | "reportes" | "admin">("catalogo");
  const [currency, setCurrency] = useState<"MXN" | "USD" | "EUR">("MXN");
  const token = session?.access_token;
  const role = session?.user.role;
  const total = useMemo(() => Object.entries(cart).reduce((sum, [id, quantity]) => {
    const product = products.find((item) => item.id === id);
    return sum + Number(product?.precio || 0) * quantity;
  }, 0), [cart, products]);
  const tabs: DashboardTab[] = ["catalogo", "ventas"];
  if (role === "Administrador" || role === "Consultor") tabs.push("reportes");
  if (role === "Administrador") tabs.push("admin");
  const exchangeRate = currency === "MXN" ? 1 : exchange?.rates[currency];
  const displayPrice = (value: number) => exchangeRate
    ? new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(value * exchangeRate)
    : currency === "MXN" ? formatPrice(value) : "Tipo de cambio sin datos";

  async function login() {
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

  async function submitSale() {
    const items = Object.entries(cart).filter(([, quantity]) => quantity > 0).map(([producto_id, cantidad]) => ({ producto_id, cantidad }));
    try {
      await request(SALES_API, "/api/sales", token, { method: "POST", body: JSON.stringify({ items }) });
      setCart({}); Alert.alert("Venta registrada", "El inventario se descontó de forma atómica."); await refresh();
    } catch (issue) { setError((issue as Error).message); }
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

  async function getWeather() {
    try {
      const result = await request<any>(SALES_API, `/api/external/weather?latitude=${latitude}&longitude=${longitude}`, token);
      setWeather(result.current);
    } catch (issue) { setError((issue as Error).message); }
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
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.loginCard}>
          <Text style={styles.brandTitle}>Omnimex</Text><Text style={styles.muted}>Gestión de ventas e inventario</Text>
          <Field placeholder="Correo electrónico" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
          <Field placeholder="Contraseña" secureTextEntry value={password} onChangeText={setPassword} />
          {!!error && <Text style={styles.error}>{error}</Text>}
          <Button title={loading ? "Validando..." : "Entrar"} onPress={login} disabled={loading} />
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}><View><Text style={styles.brandTitle}>Omnimex</Text><Text style={styles.muted}>{session.user.nombre} · {role}</Text></View><Button title="Salir" secondary onPress={() => setSession(null)} /></View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.tabs}>
        {tabs.map((tab) => <TouchableOpacity key={tab} onPress={() => setView(tab)} style={[styles.tab, view === tab && styles.activeTab]}><Text style={[styles.tabText, view === tab && styles.activeTabText]}>{tab}</Text></TouchableOpacity>)}
      </View>
      {view === "catalogo" && <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.rowBetween}><Text style={styles.heading}>Productos</Text><View style={styles.row}><Button title={currency} secondary onPress={() => setCurrency(currency === "MXN" ? "USD" : currency === "USD" ? "EUR" : "MXN")} /><Button title={loading ? "Cargando" : "Actualizar"} secondary onPress={refresh} /></View></View>
        {products.map((product) => <View key={product.id} style={styles.productCard}>
          <View style={styles.flex}><Text style={styles.productName}>{product.nombre}</Text><Text style={styles.muted}>{product.sku} · {product.categoria || "Abarrotes"} · {product.stock} en stock</Text><Text style={styles.price}>{displayPrice(product.precio)}</Text></View>
          {(role === "Vendedor" || role === "Administrador") && <View style={styles.qtyControls}><TouchableOpacity onPress={() => setCart({ ...cart, [product.id]: Math.max(0, (cart[product.id] || 0) - 1) })}><Text style={styles.qtyButton}>−</Text></TouchableOpacity><Text style={styles.quantity}>{cart[product.id] || 0}</Text><TouchableOpacity onPress={() => setCart({ ...cart, [product.id]: Math.min(product.stock, (cart[product.id] || 0) + 1) })}><Text style={styles.qtyButton}>+</Text></TouchableOpacity></View>}
          {role === "Administrador" && <View style={styles.row}><Button title="Editar" secondary onPress={() => { setEditingProduct(product.id); setProductDraft({ nombre: product.nombre, sku: product.sku, precio: String(product.precio), stock: String(product.stock), categoria_id: product.categoria_id, proveedor_id: product.proveedor_id }); }} /><Button title="Eliminar" secondary onPress={() => deleteProduct(product)} /></View>}
        </View>)}
        {(role === "Administrador" || role === "Vendedor") && <View style={styles.card}><Text style={styles.heading}>Venta actual · {displayPrice(total)}</Text><Button title="Registrar venta" onPress={submitSale} disabled={!total} /></View>}
        {role === "Administrador" && <View style={styles.card}><Text style={styles.heading}>{editingProduct ? "Editar producto" : "Nuevo producto"}</Text>{(["nombre", "sku", "precio", "stock", "categoria_id", "proveedor_id"] as const).map((key) => <Field key={key} placeholder={key} value={productDraft[key]} onChangeText={(value) => setProductDraft({ ...productDraft, [key]: value })} />)}<Button title="Guardar producto" onPress={saveProduct} /></View>}
        {(role === "Administrador" || role === "Vendedor") && <View style={styles.card}><Text style={styles.heading}>Asistente de ventas inteligente</Text>
          {chatMessages.map((msg, i) => (
            <View key={i} style={[styles.chatBubble, msg.role === "user" ? styles.chatUser : styles.chatAssistant, msg.model === "error" && styles.chatError]}>
              <Text style={styles.chatSender}>{msg.role === "user" ? "Tú" : `Asistente (${msg.model || "IA"})`}</Text>
              <Text style={styles.chatText}>{msg.text}</Text>
            </View>
          ))}
          {assistantLoading && <View style={[styles.chatBubble, styles.chatAssistant]}><Text style={styles.muted}>Consultando…</Text></View>}
          <Field placeholder="¿Qué producto combina con el café?" value={question} onChangeText={setQuestion} />
          <Button title={assistantLoading ? "Consultando…" : "Preguntar"} onPress={ask} disabled={assistantLoading} />
        </View>}
        <View style={styles.card}><Text style={styles.heading}>Servicios externos</Text><Button title={exchangeLoading ? "Consultando…" : "Consultar tipo de cambio MXN"} secondary onPress={getExchange} disabled={exchangeLoading} />{!!exchange && <><Text style={styles.muted}>MXN {exchange.rates.MXN?.toFixed(4)} · USD {exchange.rates.USD?.toFixed(4)} · EUR {exchange.rates.EUR?.toFixed(4)}</Text><Text style={styles.muted}>Fecha de cotización: {exchange.date}</Text></>}<Field placeholder="Latitud" keyboardType="decimal-pad" value={latitude} onChangeText={setLatitude} /><Field placeholder="Longitud" keyboardType="decimal-pad" value={longitude} onChangeText={setLongitude} /><Button title="Consultar clima" secondary onPress={getWeather} />{!!weather && <Text style={styles.muted}>{weather.temperature_2m}° · humedad {weather.relative_humidity_2m}%</Text>}</View>
      </ScrollView>}
      {view === "ventas" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Ventas recientes</Text>{sales.map((sale: any) => <View key={sale.id} style={styles.card}><Text style={styles.productName}>{formatPrice(sale.total)} · {sale.estado}</Text><Text style={styles.muted}>{new Date(sale.fecha).toLocaleString()} · Vendedor: {sale.vendedor_nombre || users.find((u: any) => u.id === sale.vendedor_id)?.nombre || sale.vendedor_id}</Text><Text style={styles.muted}>{sale.items.map((item: any) => `${item.nombre} ×${item.cantidad}`).join(", ")}</Text></View>)}</ScrollView>}
      {view === "reportes" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Reportes PDF y Excel</Text>{["sales", "inventory", "top-products", "sales-by-vendor"].map((kind) => <View key={kind} style={styles.card}><Text style={styles.productName}>{kind}</Text><View style={styles.row}><Button title="PDF" onPress={() => downloadReport("pdf", kind)} /><Button title="Excel" secondary onPress={() => downloadReport("xlsx", kind)} /></View></View>)}</ScrollView>}
      {view === "admin" && role === "Administrador" && <ScrollView contentContainerStyle={styles.content}><Text style={styles.heading}>Administración</Text>
        <View style={styles.card}><Text style={styles.productName}>Usuarios y roles</Text>{(["nombre", "email", "password", "role"] as const).map((key) => <Field key={key} placeholder={key} secureTextEntry={key === "password"} value={userDraft[key]} onChangeText={(value) => setUserDraft({ ...userDraft, [key]: value } as typeof userDraft)} />)}<Button title="Crear usuario" onPress={createUser} />
          {users.map((item) => <View key={item.id} style={styles.userRow}><Text style={styles.flex}>{item.nombre} · {item.email} · {item.role}</Text><Button title="Cambiar rol" secondary onPress={() => roleChange(item, item.role === "Administrador" ? "Vendedor" : item.role === "Vendedor" ? "Consultor" : "Administrador")} /><Button title="Eliminar" secondary onPress={() => removeUser(item)} /></View>)}
        </View>
        <View style={styles.card}><Text style={styles.productName}>Predicción y reabasto</Text><Button title="Analizar demanda" onPress={loadForecast} />{forecast.map((item) => <View key={item.producto_id} style={styles.forecast}><Text style={styles.productName}>{item.nombre}</Text><Text style={styles.muted}>{item.dias_hasta_agotarse} días de stock · {item.recomendacion}</Text><View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, 100 / Math.max(1, item.dias_hasta_agotarse || 1))}%` }]} /></View></View>)}</View>
      </ScrollView>}
    </SafeAreaView>
  );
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
  productCard: { flexDirection: "row", alignItems: "center", backgroundColor: "white", padding: 14, borderRadius: 12, gap: 8 },
  productName: { fontSize: 15, fontWeight: "700", color: "#1c3548" },
  price: { color: "#1b668c", fontWeight: "800", marginTop: 6 },
  flex: { flex: 1 },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 11 },
  qtyButton: { backgroundColor: "#e9f2f7", overflow: "hidden", borderRadius: 9, paddingHorizontal: 10, paddingVertical: 3, color: "#153a5b", fontSize: 21, fontWeight: "800" },
  quantity: { fontWeight: "700" },
  card: { backgroundColor: "white", borderRadius: 12, padding: 15, gap: 10 },
  input: { borderWidth: 1, borderColor: "#d5e0e7", borderRadius: 8, backgroundColor: "white", paddingHorizontal: 12, paddingVertical: 11, color: "#173a54" },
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
