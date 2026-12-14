# Progreso del proyecto Omnimex

Estado actualizado durante la auditoría solicitada. El código y los manifiestos están preparados; las verificaciones que necesitan servicios/credenciales externos siguen explícitamente pendientes.

## Estado por fase

- [x] Paso 0: requisitos y repositorio.
- [x] F1 implementada: esquema PostgreSQL, seed idempotente de 200 productos y API de productos con JWT/CRUD/descuento atómico.
- [x] F2 implementada: usuarios/roles Mongo, ventas con compensación, reportes y endpoints de servicios externos.
- [x] F3 implementada: asistente con Groq (`qwen/qwen3.8-27b`) como proveedor principal, Gemini como respaldo y catálogo de Postgres como fallback automático. Pruebas y consultas reales verificadas.
- [x] F4 implementada: web React/Vite con endpoints configurables por `VITE_*`.
- [x] F5 implementada: Expo/React Native con endpoints `EXPO_PUBLIC_*`; typecheck y bundle Android pasan.
- [x] F6 implementada: manifiestos de despliegue, documentación, pruebas y checklist de rúbrica.

## Validación ejecutada en esta iteración

- backend-productos: `npm test -- --runInBand` — **13 pruebas pasaron en 3 suites**.
- backend-ventas: `python -m pytest -q` — **17 pasaron** (11 warnings de deprecación).
- web: `npm test -- --run` — **6 pasaron en 2 suites**; `npm run build` pasó.
- móvil: `npm run typecheck` pasó; `npx expo export --platform android` pasó.
- `EmailStr` estándar en login/alta/edición; las tres cuentas de prueba migradas a `@omnimex.com`, contraseñas verificadas por login HTTP 200 y cero cuentas restantes con dominio reservado.
- backend-ventas reiniciado con `app.main:app` en `:8000`; Web y móvil apuntan a las URLs configuradas en sus `.env` y envían el login a `/api/auth/login`.
- Los errores de validación FastAPI (`detail` como lista) se muestran usando sus `msg` en web y móvil.
- Seed aplicado a PostgreSQL: **200 productos**; incluye Laptop, Mouse, Teclado, Monitor y Audífonos, manteniendo stock existente en upsert.
- Health real: `http://127.0.0.1:3001/health` y `http://127.0.0.1:8000/health` respondieron HTTP 200 con sus bases disponibles.
- Venta E2E real con servicios y bases conectados en una instancia nueva temporal de backend-ventas en `:8002`: válida HTTP 201, inventario 15→14 y venta persistida; stock insuficiente HTTP 409 e inventario intacto; producto inexistente HTTP 404. La compensación por fallo de Mongo quedó cubierta por una prueba automatizada con fallo simulado, no con fallo inducido en la base real.
- No se llamó a Gemini con la clave. La integración se probó con mocks y el fallo del proveedor tiene tratamiento explícito. No se verificaron flujos completos desde navegador/dispositivo ni se hizo despliegue cloud.
- Se mantiene pendiente atender advisories de npm reportados anteriormente; la actualización forzada implicaría cambiar la versión mayor de Expo y no se aplicó dentro de esta iteración.

## Pendientes que requieren acción/configuración del propietario

- Para móvil físico, cambiar `EXPO_PUBLIC_PRODUCTS_API_URL` y `EXPO_PUBLIC_SALES_API_URL` de loopback a la IP LAN del equipo; `127.0.0.1` solo funciona desde emulador/host local.
- Proporcionar/confirmar `assets/logo.png` y probar la descarga de reportes desde cada cliente. No se validó reporte renderizado con el logo.
- Probar Gemini real y los flujos de cliente cuando se elija explícitamente; el secreto no se transmitió ni se mostró durante esta sesión.
- Crear Supabase, Atlas, Render, Railway/Koyeb/Cloud Run, Vercel y EAS; configurar dominios/CORS y validar endpoints publicados.

## Registro de fases

| Fase | Estado del código | Pendiente |
|---|---|---|
| Paso 0 | Completado | — |
| F1 | Implementada; 13 pruebas Jest; 200 productos en PostgreSQL | — |
| F2 | Implementada; 17 pruebas FastAPI; health, login y ventas reales comprobadas | — |
| F3 | Implementada; pruebas de integración mock pasan | Validar proveedor Gemini real |
| F4 | Implementada; 6 pruebas y build web pasan | Login/descargas desde navegador |
| F5 | Implementada; typecheck y bundle Android pasan | Prueba en dispositivo físico con IP LAN |
| F6 | Documentación y despliegue preparados | URLs cloud y logo proporcionado |

Commits previos: `114e8ec` (F1), `2886ab1` (F2), `813cd40` (F3–F6 agrupadas).

## Actualización 2026-12-13

- Clima automático por geolocalización en web y móvil, con fallback a Querétaro y actualización cada 10 minutos.
- Tipo de cambio consultado al cargar y mostrado en MXN, USD y EUR con fecha de cotización.
- Catálogo mantenido en exactamente 200 productos, incluyendo Aguacate, Jitomate, Limón, Cebolla, Plátano y Manzana por kilo.
- Endpoint `GET /api/products/sku/:sku` disponible para los tres roles.
- Escáner móvil con Expo Camera, permisos, prevención de lecturas repetidas y controles de cantidad para venta.
- Impresión web de códigos QR por producto con PDF y logo.
- Diseño con paleta Omnimex, chips de stock, tarjetas de resumen, skeletons y navegación móvil por pestañas.
- Validación inicial: backend-productos 15 pruebas pasan; backend-ventas 20 pruebas pasan; web 6 pruebas y build pasan; móvil typecheck y export Android pasan.

## Auditoría 2026-12-13

- Corregida la validación de nombres de usuario para rechazar nombres compuestos solo por espacios.
- Normalizada la URL configurable de tipo de cambio para aceptar correctamente una base que ya termine en `/latest`.
- Agregado timeout de 25 segundos a las solicitudes HTTP móviles, con mensaje explícito al abortarse.
- Alineados `expo-camera` y `expo-location` con Expo SDK 52 (`~16.0.18` y `~18.0.10`).
- Validación final: backend-productos 15 pruebas pasan; backend-ventas 21 pruebas pasan; web 6 pruebas pasan y build pasa; móvil typecheck y export Android pasan.

## Corrección del asistente IA 2026-12-13

- Las ventas cruzadas del asistente se resuelven ahora contra el catálogo completo por `producto_id` o nombre.
- Los productos sugeridos se incorporan al contexto aunque estén fuera de los diez resultados más relevantes de la pregunta, con precio y stock reales.
- Los productos históricos que ya no existen se omiten del contexto y de las recomendaciones.

## Mejora de interfaz web y móvil 2026-12-14

- Catálogo web con paginación de 15 elementos, filtros por categoría y stock bajo, ordenación, búsqueda y vistas de tabla/tarjetas.
- Ticket de venta web con controles de cantidad, validación de stock, confirmación y actualización del catálogo.
- Tarjetas plegables para servicios externos e historial, con estado conservado durante la sesión web.
- Catálogo móvil con búsqueda, filtros, paginación y hoja desplegable de venta actual.
- Validación: web 8 pruebas pasan y build pasa; móvil typecheck pasa.

## Refinamiento visual del ticket 2026-12-14

- Ajustado el panel lateral y la hoja inferior del ticket para mejorar alineación, área táctil, espaciado y comportamiento responsivo.
- Conservados controles de cantidad, subtotales, total por moneda, confirmación, mensajes de stock y permisos por rol.
- Validación final: web 8 pruebas pasan y build pasa; móvil typecheck pasa.

## Rediseño comercial Omnimex 2026-12-14

- Identidad: reemplazados los logos corruptos por versiones transparentes en PNG/SVG con “GESTIÓN DE VENTAS MULTIPLATAFORMA”.
- Login web: mostrar/ocultar contraseña, validación propia, foco inicial, ayuda de cuenta y `role="alert"`/`aria-live`.
- Navegación web: barra lateral por rol y ruta hash persistente para dashboard, punto de venta, catálogo, inventario, ventas, usuarios, reportes, IA, servicios y ayuda.
- Catálogo: filtros por categoría y proveedor, rango de precio y reglas de navegación probadas por rol.
- Punto de venta: confirmación antes de registrar, estado de carga, detalle de éxito y mensajes de stock más claros.
- Móvil: login con mostrar/ocultar contraseña y mensajes accesibles; navegación por pestañas conservada y alineada con permisos.
- Validación: web 12 pruebas pasan y build pasa; móvil typecheck pasa.

## Evidencia final de validación 2026-12-14

- backend-productos: 15 pruebas pasan en 3 suites.
- backend-ventas: 22 pruebas pasan.
- web: 12 pruebas pasan en 4 suites y `npm run build` pasa.
- móvil: `npm run typecheck` pasa y `npx expo export --platform android` genera el bundle Android.
- Capturas pendientes: login web/móvil, dashboard, punto de venta, catálogo, inventario, usuarios, reportes, IA, servicios y vistas 360/390/768/1440 px.
- Pendientes externos: despliegues cloud reales, cuentas Supabase/Atlas/Render/Railway/Vercel/EAS y validación de proveedores IA/Groq/Gemini con credenciales del propietario.

## Logo Omnimexus 2026-12-14

- Sustituida la identidad visual anterior por la imagen proporcionada por el usuario.
- El logo se usa en las rutas web públicas y en la carpeta raíz de assets.
- Validación: web 12 pruebas pasan y build pasa.

## Auditoría comercial frontend 2026-12-14

- Rama de trabajo: `fix/frontend-commercial-qa`.
- Logo horizontal ampliado en login y versión compacta en topbar/sidebar.
- Health check real periódico de `/health` para ambos backends, con estados conectado/degradado/sin conexión y reintento manual.
- Rutas hash convertidas a vistas condicionadas por rol; navegación lateral conserva la vista activa y el enfoque.
- Respuestas IA se muestran sin sintaxis Markdown cruda.
- Ventas muestran nombre del vendedor cuando la API lo devuelve o resuelve desde MongoDB; reportes usan nombres visibles.
- Fechas de venta y reportes normalizadas para presentación en `America/Mexico_City` y formato es-MX.
- Umbral unificado: stock 0 = agotado; 1-10 = stock bajo; 11 o más = stock alto.
- El seed usa rangos plausibles por categoría y fija Aguacate kg en `$58.90 MXN`; mantiene los 200 productos.
- Las dependencias pesadas de PDF/QR se cargan bajo demanda para reducir el bundle inicial.
- Riesgo documentado de JWT en `localStorage`; no se afirma migración a cookie HTTP-only, que requeriría cambios de despliegue/CORS.

## Validación ejecutada 2026-12-14

- backend-productos: `npm test` — **16 pruebas pasan**.
- backend-ventas: `python -m pytest` — **22 pruebas pasan**, 14 warnings de deprecación.
- web: `npm test` — **16 pruebas pasan**; `npm run build` pasa.
- móvil: `npm run typecheck` pasa.
- móvil: `npx expo export --platform android` pasa; Android exporta `AppEntry-3e4d05c7d7d2021464516c8c9aedaed8.hbc` de 1.66 MB.
- Web build: `index-DIl4Reo-.css` 18.03 kB, `index-C0Z47yma.js` 185.81 kB y el mayor chunk PDF `jspdf.es.min-DL79mY-b.js` 390.51 kB. No hay chunk mayor a 500 kB en esta salida.
