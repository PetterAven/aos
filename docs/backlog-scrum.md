# Backlog Scrum de Omnimex

Estimación en puntos de historia (SP). Criterios de aceptación son observables en demo; cada historia puede convertirse en una tarjeta Trello.

## Sprint 1 — Catálogo y acceso (F1)

- **HU-01 (8 SP):** Como Administrador quiero iniciar sesión para usar funciones según mi rol. **Aceptación:** credencial inválida devuelve 401; token JWT válido autentica; token vencido o ausente no permite acceder.
- **HU-02 (8 SP):** Como Administrador quiero crear, consultar, actualizar y eliminar productos para mantener el catálogo. **Aceptación:** SKU único, precio/stock válidos, rol de administrador requerido al modificar.
- **HU-03 (8 SP):** Como Vendedor quiero descontar productos de una venta solo si hay existencia para evitar inventario negativo. **Aceptación:** descuento condicional dentro de transacción; si una línea falla, no cambia ninguna línea.
- **HU-04 (5 SP):** Como Consultor quiero consultar productos y categorías para preparar reportes. **Aceptación:** lectura disponible; modificación responde 403.

## Sprint 2 — Usuarios, ventas y automatización (F2–F3)

- **HU-05 (8 SP):** Como Administrador quiero administrar usuarios y roles para controlar permisos. **Aceptación:** email único, hash bcrypt, rol existente; usuario con ventas no se elimina.
- **HU-06 (13 SP):** Como Vendedor quiero guardar una venta con su detalle y total para cerrar una operación. **Aceptación:** vendedor existente y habilitado; producto existente; cantidad > 0; el precio se obtiene del servicio; Mongo falla → compensación del stock.
- **HU-07 (8 SP):** Como Consultor quiero reportes filtrados por periodo, vendedor, categoría y producto para analizar resultados. **Aceptación:** PDF y XLSX legibles con filtros y totales.
- **HU-08 (5 SP):** Como Vendedor quiero consultar cambio y clima para informar al cliente y contextualizar el dashboard. **Aceptación:** Frankfurter/Open-Meteo configurados, timeout controlado, sin tasa o clima inventado.
- **HU-09 (8 SP):** Como Vendedor quiero preguntar al asistente por disponibilidad y ventas cruzadas para vender mejor. **Aceptación:** respuesta breve en español, contexto del catálogo/historial, control de rol y errores del proveedor.
- **HU-10 (8 SP):** Como Administrador quiero una predicción de riesgo de agotamiento para priorizar reabasto. **Aceptación:** API de ventas Mongo calcula promedio/pendiente y muestra productos críticos.

## Sprint 3 — Clientes (F4–F5)

- **HU-11 (8 SP):** Como usuario quiero operar el catálogo desde web para consultar o mantener productos según rol. **Aceptación:** React responsive, errores/carga visibles y backend vuelve a validar permisos.
- **HU-12 (8 SP):** Como Vendedor quiero registrar ventas desde web/móvil con la misma regla de stock. **Aceptación:** ambas apps consumen el mismo endpoint de ventas y muestran respuesta de stock insuficiente.
- **HU-13 (5 SP):** Como Administrador quiero ver usuarios, pronóstico, clima y cambio en ambos clientes. **Aceptación:** datos visibles en web y Expo; opciones restringidas por rol.
- **HU-14 (5 SP):** Como Consultor quiero descargar reportes desde web y móvil. **Aceptación:** PDF/XLSX con filtros y autenticación.

## Sprint 4 — Evidencia, calidad y despliegue (F6)

- **HU-15 (8 SP):** Como estudiante quiero ejecutar pruebas repetibles para defender calidad y reglas críticas. **Aceptación:** tres pruebas mínimas por backend y cliente; evidencia de salida real registrada.
- **HU-16 (8 SP):** Como evaluador quiero comprender arquitectura, modelo de datos y patrones con diagramas. **Aceptación:** Mermaid actualizado al código y referencias de Repository/DI.
- **HU-17 (8 SP):** Como usuario quiero desplegar servicios sin exponer claves para probarlos remotamente. **Aceptación:** Render, Railway/alternativa, Vercel y Expo documentados; variables sensibles fuera de Git.
- **HU-18 (3 SP):** Como equipo quiero una guía de defensa para explicar cada módulo. **Aceptación:** archivos reales y preguntas probables con respuesta.
