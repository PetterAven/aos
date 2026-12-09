# Componentes del cliente web y móvil

```mermaid
classDiagram
  class WebApp {
    +login(email, password)
    +refreshProducts()
    +createProduct()
    +saveProduct(product)
    +submitSale()
    +loadForecast()
    +askAssistant()
    +downloadReport(format, type)
  }
  class MobileApp {
    +login()
    +refresh()
    +submitSale()
    +saveProduct()
    +loadForecast()
    +downloadReport(format, type)
  }
  class AccessPolicy {
    +canManageProducts(role)
    +canCreateSales(role)
    +canSeeReports(role)
  }
  WebApp ..> AccessPolicy : permisos de presentación
  MobileApp ..> AccessPolicy : reglas equivalentes
```

## Paquetes reales

- Web: `web/src/main.jsx` concentra vistas y flujos del dashboard; `web/src/lib/access.js` agrupa reglas de presentación; `web/src/style.css` da el diseño adaptable.
- Móvil: `mobile/App.tsx` ofrece login, catálogo, venta, usuarios, asistentes, reportes y dashboard; estilos con React Native `StyleSheet`.
- Los dos clientes usan HTTP + JWT. La autorización del cliente solo controla visibilidad y experiencia; el backend vuelve a validar cada rol.
