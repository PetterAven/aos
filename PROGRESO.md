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

## Validación ejecutada (2026-12-09)

- backend-productos: `npm test -- --runInBand` — **12 pruebas pasaron en 3 suites** (Node 22.20.0).
- backend-ventas: `python -m pytest -q` — **12 pasaron**; `python -m compileall -q app tests scripts` pasó (Python 3.13.5).
- web: `npm test` — **4 pasaron**; `npm run build` pasó.
- móvil: `npm run typecheck` pasó; `npx expo export --platform android` pasó tras agregar la dependencia SDK-compatible `expo-asset`.
- seed estático: **200 productos, nombres y SKUs únicos en 20 categorías**. No cargado en PostgreSQL.
- Las APIs públicas de Frankfurter y Open-Meteo respondieron durante las probes directas; las rutas autenticadas de Omnimex no se pudieron probar sin BD/JWT.
- Health real accesible en `localhost:8000`: **HTTP 503 / MongoDB no disponible**. `localhost:3001` no tenía servicio escuchando.
- No se ejecutó venta real ni conexión a Supabase/Atlas: no existen `.env` locales ni credenciales configuradas. No se desplegó infraestructura.
- Instalación/auditoría npm reporta advisories en dependencias: 23 en árbol de backend-productos durante instalación y 39 en mobile (33 moderate, 5 high, 1 critical). La corrección automática forzada requeriría actualizar Expo fuera del major actual; no se aplicó para evitar una migración de stack no validada.

## Pendientes que requieren configuración del propietario

- Crear `.env` locales desde los cuatro `.env.example`, configurar `DATABASE_URL`, `MONGODB_URI`, JWT compartido, `PRODUCTS_SERVICE_URL` y URLs del cliente. No compartir credenciales en el chat.
- Ejecutar `npm run seed` para aplicar esquema y catálogo; ejecutar `python -m scripts.seed_users` para crear roles/cuentas de prueba. Las contraseñas se eligen en consola y nunca se imprimen.
- Proporcionar `assets/logo.png`; habilitar Gemini con `GEMINI_API_KEY` si se desea probar el asistente.
- Crear Supabase, Atlas, Render, Railway/Koyeb/Cloud Run, Vercel y EAS; configurar dominios/CORS y validar endpoints publicados.
- Repetir la venta válida, stock insuficiente, producto inexistente y compensación contra servicios reales; los casos actuales de integración de saga usan fakes.

## Registro de fases

| Fase | Estado del código | Pendiente |
|---|---|---|
| Paso 0 | Completado | — |
| F1 | Implementada; Jest, nombres y SKUs estáticos verificados | Aplicar esquema/seed a DB real |
| F2 | Implementada; 12 pruebas FastAPI pasan | Probar Mongo/PostgreSQL reales y cuentas |
| F3 | Implementada | API key Gemini y servicio de ventas conectado |
| F4 | Implementada; 4 pruebas y build web pasan | Login/E2E con APIs reales |
| F5 | Implementada; typecheck y bundle Android pasan | Build firmado y prueba en dispositivo real |
| F6 | Documentación y despliegue preparados | URLs cloud y logo proporcionado |

Commits previos: `114e8ec` (F1), `2886ab1` (F2), `813cd40` (F3–F6 agrupadas).
