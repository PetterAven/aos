# Progreso del proyecto Omnimex

Estado actualizado durante la auditoría solicitada. El código y los manifiestos están preparados; las verificaciones que necesitan servicios/credenciales externos siguen explícitamente pendientes.

## Estado por fase

- [x] Paso 0: requisitos y repositorio.
- [x] F1 implementada: esquema PostgreSQL, seed idempotente de 200 productos y API de productos con JWT/CRUD/descuento atómico.
- [x] F2 implementada: usuarios/roles Mongo, ventas con compensación, reportes y endpoints de servicios externos.
- [x] F3 implementada: asistente Gemini y agente predictivo. Prueba real de Gemini pendiente de API key.
- [x] F4 implementada: web React/Vite con endpoints configurables por `VITE_*`.
- [x] F5 implementada: Expo/React Native con endpoints `EXPO_PUBLIC_*`; typecheck y bundle Android pasan.
- [x] F6 implementada: manifiestos de despliegue, documentación, pruebas y checklist de rúbrica.

## Validación ejecutada en esta iteración

- backend-productos: `npm test -- --runInBand` — **13 pruebas pasaron en 3 suites**.
- backend-ventas: `python -m pytest -q` — **16 pasaron** (11 warnings de deprecación); `python -m compileall -q app tests scripts` pasó.
- web: `npm test -- --run` — **4 pasaron**; `npm run build` pasó.
- móvil: `npm run typecheck` pasó; `npx expo export --platform android` pasó.
- Seed aplicado a PostgreSQL: **200 productos**; incluye Laptop, Mouse, Teclado, Monitor y Audífonos, manteniendo stock existente en upsert.
- Health real: `http://127.0.0.1:3001/health` y `http://127.0.0.1:8000/health` respondieron HTTP 200 con sus bases disponibles.
- Venta E2E real con servicios y bases conectados en una instancia nueva temporal de backend-ventas en `:8002`: válida HTTP 201, inventario 15→14 y venta persistida; stock insuficiente HTTP 409 e inventario intacto; producto inexistente HTTP 404. La compensación por fallo de Mongo quedó cubierta por una prueba automatizada con fallo simulado, no con fallo inducido en la base real.
- La instancia preexistente en `:8000` responde health 200, pero su configuración cargada no tiene `PRODUCTS_SERVICE_URL` y devuelve HTTP 503 al registrar ventas. Windows reporta un PID que no corresponde a un proceso visible; no se pudo reiniciar esa instancia desde esta sesión.
- No se llamó a Gemini con la clave. La integración se probó con mocks y el fallo del proveedor tiene tratamiento explícito. No se verificaron flujos completos desde navegador/dispositivo ni se hizo despliegue cloud.
- Se mantiene pendiente atender advisories de npm reportados anteriormente; la actualización forzada implicaría cambiar la versión mayor de Expo y no se aplicó dentro de esta iteración.

## Pendientes que requieren acción/configuración del propietario

- Reiniciar el backend de ventas que actualmente ocupa el puerto 8000 desde la terminal/entorno que lo lanzó para que lea `PRODUCTS_SERVICE_URL`; después confirmar `GET /health` y repetir la venta válida en `:8000`. Los servicios actuales usan sus `.env` locales, ignorados por Git.
- Para móvil físico, cambiar `EXPO_PUBLIC_PRODUCTS_API_URL` y `EXPO_PUBLIC_SALES_API_URL` de loopback a la IP LAN del equipo; `127.0.0.1` solo funciona desde emulador/host local.
- Proporcionar/confirmar `assets/logo.png` y probar la descarga de reportes desde cada cliente. No se validó reporte renderizado con el logo.
- Probar Gemini real y los flujos de cliente cuando se elija explícitamente; el secreto no se transmitió ni se mostró durante esta sesión.
- Crear Supabase, Atlas, Render, Railway/Koyeb/Cloud Run, Vercel y EAS; configurar dominios/CORS y validar endpoints publicados.

## Registro de fases

| Fase | Estado del código | Pendiente |
|---|---|---|
| Paso 0 | Completado | — |
| F1 | Implementada; 13 pruebas Jest; 200 productos en PostgreSQL | — |
| F2 | Implementada; 16 pruebas FastAPI; health y ventas comprobadas en E2E con bases reales | Reiniciar instancia existente en `:8000` para reconectar productos |
| F3 | Implementada; pruebas de integración mock pasan | Validar proveedor Gemini real |
| F4 | Implementada; 4 pruebas y build web pasan | Login/descargas desde navegador |
| F5 | Implementada; typecheck y bundle Android pasan | Prueba en dispositivo físico con IP LAN |
| F6 | Documentación y despliegue preparados | URLs cloud y logo proporcionado |

Commits previos: `114e8ec` (F1), `2886ab1` (F2), `813cd40` (F3–F6 agrupadas).
