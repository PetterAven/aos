# Componentes del cliente web y móvil

Las pantallas están implementadas en las funciones `App` de React; los métodos del diagrama son funciones internas reales de cada componente.

```mermaid
classDiagram
  namespace web_src {
    class WebApp {
      -session
      -products
      -cart
      -currency
      +login(email, password)
      +refreshProducts()
      +createProduct(event)
      +saveProduct(product)
      +deleteProduct(product)
      +submitSale()
      +loadForecast()
      +askAssistant(event)
      +loadExchange()
      +loadWeather(event)
      +downloadReport(format, tipo)
    }
    class AccessPolicy {
      +canManageProducts(role)
      +canCreateSales(role)
      +canSeeReports(role)
      +formatCurrency(amount, currency)
    }
  }
  namespace mobile_app {
    class MobileApp {
      -session
      -products
      -cart
      -currency
      +login()
      +refresh()
      +saveProduct()
      +deleteProduct(product)
      +submitSale()
      +loadForecast()
      +ask()
      +getExchange()
      +getWeather()
      +downloadReport(format, tipo)
      +createUser()
      +roleChange(user, nextRole)
      +removeUser(user)
    }
  }
  WebApp ..> AccessPolicy : reglas de presentación
```

## Paquetes y archivos reales

- Web: `web/src/main.jsx` mantiene estado y flujos; `web/src/lib/access.js` define permisos de presentación/formato; `web/src/style.css` adapta el dashboard.
- Móvil: `mobile/App.tsx` ofrece login, catálogo, ventas, usuarios, asistentes, reportes y dashboard; estilos con React Native `StyleSheet`.
- Ambos usan `VITE_*` o `EXPO_PUBLIC_*` para los orígenes de APIs y envían JWT. La autorización del cliente solo controla visibilidad y experiencia; el backend vuelve a validar cada operación.

## Navegación y diseño de la interfaz comercial

- Web: `web/src/components/Navigation.jsx` define navegación lateral por rol y rutas hash; `Login.jsx` contiene validación accesible y mostrar/ocultar contraseña; `Logo.jsx` usa el SVG/PNG Omnimex corregido.
- Web: `web/src/lib/navigation.js` normaliza rutas y bloquea vistas no autorizadas por presentación; `web/src/lib/catalog.js` concentra búsqueda, filtros de categoría/proveedor/precio y paginación.
- La navegación no introduce servicios nuevos: los componentes siguen usando `main.jsx`, los endpoints existentes y `canCreateSales/canManageProducts/canSeeReports`.
