# Omnimex — Gestión de ventas multiplataforma

Este archivo conserva los requisitos acordados para el proyecto final de Arquitectura Orientada a Servicios. Al iniciar cada sesión, leer `AGENTS.md` y `PROGRESO.md` antes de continuar.

## Sistema

Gestión de ventas multiplataforma con SOA/microservicios, base de datos en la nube, agentes de IA y APIs externas. Nombre de trabajo: **Omnimex**. Giro del catálogo: tienda de abarrotes y comercio general, tipo supermercado.

## Stack (no cambiar sin autorización)

- `/backend-productos`: Node.js + Express. Servicio de AUTH y PRODUCTOS. PostgreSQL en Supabase. Deploy: Render.
- `/backend-ventas`: Python + FastAPI. Servicio de USUARIOS/ROLES, VENTAS, REPORTES y AGENTES IA. MongoDB Atlas. Deploy: Railway (si ya no es gratis, Koyeb o Google Cloud Run). Debe ser un proveedor distinto al de `backend-productos`.
- `/web`: React + Vite (deploy en Vercel).
- `/mobile`: React Native + Expo + TypeScript; consume los mismos servicios.
- `/docs`: toda la documentación.
- JWT compartido entre servicios (mismo secreto por variable de entorno); roles: Administrador, Vendedor, Consultor. Secretos solo en `.env`; incluir `.env.example` en cada carpeta. Nunca subir secretos.

## Requisitos funcionales

### CU1 — Autenticación y permisos

Login con JWT y permisos por rol en backends, web y móvil.

- Administrador: todo.
- Vendedor: ver productos, crear ventas, ver sus ventas y usar asistente IA.
- Consultor: solo lectura y reportes/consultas avanzadas.

### CU2 — Productos

CRUD de productos en PostgreSQL normalizado (tablas: `productos`, `categorias`, `proveedores`, con llaves foráneas e índices). Script seed con al menos 200 productos reales y variados (nombre, SKU único, precio, stock, categoría y proveedor); catálogo orientado a abarrotes/supermercado.

### CU3/CU3.1 — Usuarios y roles

CRUD de usuarios y asignación de roles en MongoDB. Validar email único, rol existente y contraseña con bcrypt. No borrar usuarios con ventas (integridad en código, ya que Mongo no tiene FK).

### CU4 — Ventas e inventario estricto

Cada venta en MongoDB guarda `vendedor_id` (obligatorio y validado que exista y tenga rol Vendedor o Administrador), `items [{producto_id, nombre, cantidad, precio_unitario}]`, `total`, `fecha` y `estado`.

- Rechazar productos inexistentes y cantidades <= 0.
- Descuento atómico en PostgreSQL: `UPDATE productos SET stock = stock - :n WHERE id = :id AND stock >= :n`; si afecta 0 filas, rechazar toda la venta con error claro («stock insuficiente»).
- Orden: descontar stock (todo en una transacción) -> guardar venta en Mongo -> si Mongo falla, revertir el stock (compensación). Documentar este flujo.
- El servicio de ventas llama al servicio de productos por HTTP con el JWT (endpoint interno de descuento/reposición).

### CU5 — Reportes

Reportes PDF y Excel con logotipo (usar `/assets/logo.png` que proporcionará el usuario) y diseño profesional (encabezado, tabla con estilos, totales, fecha y pie de página): ventas por periodo, inventario/stock bajo, top productos y ventas por vendedor. Consultas avanzadas con filtros (rango de fechas, vendedor, categoría, producto) para Consultor y Administrador.

## Servicios externos (al menos dos, funcionales y documentados en `/docs/apis-externas.md`)

1. Tipo de cambio (frankfurter.app u open.er-api.com): mostrar precios/totales en MXN/USD/EUR.
2. Clima (Open-Meteo, sin key): widget en el dashboard.

Para cada servicio documentar URL, parámetros, ejemplo de respuesta, dónde se usa en el sistema y manejo de errores/timeout.

## IA (implementar ambos)

### A — Asistente conversacional

Disponible en web y móvil con Gemini API (key en `.env`, modelo Gemini Flash gratuito). Usar function calling o inyección de contexto para consultar disponibilidad/precio de productos en lenguaje natural y sugerir ventas cruzadas con base en ventas históricas. Endpoint en `backend-ventas`.

### B — Agente predictivo

En FastAPI: leer ventas de MongoDB, calcular demanda por producto (pandas: promedio móvil / regresión lineal simple), detectar productos más vendidos y en riesgo de agotarse, y devolver recomendaciones de reabasto al Administrador (endpoint y vista web/móvil con gráfica).

Documentar en `/docs/agente-ia.md`: prompt de sistema, entradas, salidas, flujo y valor que aporta.

## Calidad

- Swagger/OpenAPI visible en ambos backends (`/docs`).
- Aplicar y señalar en el código al menos un patrón de diseño (Repository) y un principio SOLID (inversión de dependencias en servicios); documentar archivo/línea en `/docs/patrones.md`.
- Pruebas: al menos 3 de cliente (Vitest/Jest) y al menos 3 de servidor por cada backend (Jest/Supertest y pytest), y que pasen. Documentar en `/docs/pruebas-IEEE829.md`: identificador, objetivo, elementos a probar, entradas, resultado esperado, resultado real, criterio de pasa/falla y ambiente.
- Validación de entradas, manejo de errores con códigos HTTP correctos, CORS configurado y logs básicos.
- UI web y móvil limpias, responsivas, con manejo de carga/errores y funciones equivalentes en ambos.

## Documentación requerida en `/docs` (Markdown con diagramas Mermaid)

1. `arquitectura-soa.md`: diagrama de arquitectura (dos lenguajes, dos hostings, gateway/comunicación, IA, APIs externas y dos BD cloud).
2. `modelo-relacional.md` (E-R normalizado, explicar 3FN) y `modelo-nosql.md` (documentos de usuarios, roles y ventas).
3. `diagrama-clases-servidor.md` y `diagrama-clases-cliente.md`, organizados por paquetes, con atributos y métodos reales del código.
4. `backlog-scrum.md`: historias «Como [rol] quiero [x] para [y]», criterios de aceptación, puntos de historia y cuatro sprints; listo para copiar a Trello.
5. `metodologia-scrum.md`: cómo se adaptó Scrum (roles, ceremonias, sprints).
6. `guia-despliegue.md`: paso a paso (Supabase, Atlas, Render, Railway/alternativa, Vercel y Expo) con variables de entorno.
7. `guia-defensa.md`: por cada módulo, explicación sencilla de cómo funciona, archivos clave y cinco preguntas probables con respuesta.
8. `autoevaluacion.md` (plantilla para el equipo).
9. `README.md` raíz con descripción, URLs de deploy, instrucciones locales y cómo probar la regla de stock.

## Fases y puntos de control

Modo de trabajo solicitado: avanzar de F1 a F6 de corrido sin esperar confirmaciones entre fases. Al terminar cada fase, hacer commits pequeños y descriptivos y actualizar `PROGRESO.md`. Solo detenerse si falta un dato irremplazable que impida continuar; las cuentas externas se dejan preparadas por variables de entorno y se explican al final.

- F1: estructura del monorepo, esquema SQL, seed de 200 productos, backend-productos con auth, CRUD y descuento atómico.
- F2: backend-ventas: usuarios/roles, ventas con regla de stock y compensación, reportes PDF/Excel, APIs externas.
- F3: agentes IA (asistente + predictivo).
- F4: cliente web completo.
- F5: cliente móvil completo.
- F6: pruebas, documentación `/docs`, archivos de deploy (`render.yaml`, `Procfile`/`Dockerfile`, etc.) y guía de despliegue.

## Datos y decisiones pendientes

- No inventar datos de conexión ni credenciales. Mantener placeholders claros en `.env.example`; las credenciales se configurarán localmente por el usuario en `.env`, que no se versiona.
- El usuario proporcionará `assets/logo.png`; preparar las integraciones para consumirlo sin inventar su marca o credenciales.
- No solicitar ni incluir secretos en el repositorio o en la conversación.
- El usuario indicó el nombre «Omnimex» y un catálogo tipo supermercado/tienda de abarrotes.
- El usuario pidió modo autónomo F1–F6, commits por fase, y priorizar regla de stock, despliegue, CRUD/roles, clientes, asistente IA, APIs externas, reportes, pruebas/documentación y agente predictivo.
