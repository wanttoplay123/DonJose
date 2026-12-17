# Arquitectura del Programa

## 1. Vista general

Arquitectura **cliente-servidor** de 3 capas, con frontend SPA y backend API REST en capas internas.

```
┌──────────────────────────────────────────────┐
│                 NAVEGADOR                     │
│  React SPA (Vite + TypeScript + Tailwind)     │
│  pages/ · components/ · api/ · hooks/         │
└──────────────────────┬───────────────────────┘
                       │ HTTPS · JSON · JWT
                       ▼
┌──────────────────────────────────────────────┐
│              API REST (Node/Express)          │
│                                               │
│  routes/         Definición de endpoints      │
│  middlewares/    auth, roles, validación Zod  │
│  controllers/    Reciben request → respuesta  │
│  services/       LÓGICA DE NEGOCIO            │
│  repositories/   Acceso a datos vía Prisma    │
│  utils/          dinero, fechas, errores      │
└──────────────────────┬───────────────────────┘
                       │ Prisma ORM
                       ▼
┌──────────────────────────────────────────────┐
│      SQLite (dev)  /  PostgreSQL (prod)       │
│  usuarios · clientes · creditos · cuotas ·    │
│  abonos · auditoria                           │
└──────────────────────────────────────────────┘
```

## 2. Por qué esta arquitectura

| Decisión | Motivo |
|---|---|
| SPA + API REST | Separación clara frontend/backend; la API sirve luego a una app móvil sin reescribir lógica |
| Backend en capas | La lógica de dinero (saldos, mora) queda aislada y testeable; los controladores no saben de SQL |
| Prisma | Migraciones versionadas, consultas tipadas, transacciones simples |
| TypeScript estricto | Un error de tipo en un cálculo de saldo se detecta al compilar, no en producción |
| SQLite → PostgreSQL | Empezar sin infraestructura y migrar a producción sin cambiar el código (solo la URL de conexión) |
| Moneda en centavos | Enteros evitan errores de coma flotante en abonos acumulados |

## 3. Capas del backend

Flujo de una petición (ejemplo: registrar abono):

```
POST /api/creditos/12/abonos
  1. middleware auth        → valida JWT, adjunta req.usuario
  2. middleware roles       → verifica permiso
  3. middleware validación  → Zod valida body (monto, fecha, método)
  4. controller             → llama al service, arma la respuesta HTTP
  5. service                → reglas: monto > 0, monto <= saldo,
                              abre transacción, crea abono,
                              recalcula estado del crédito
  6. repository             → Prisma: INSERT abono + UPDATE credito
  7. respuesta              → 201 { abono, creditoActualizado }
```

Regla de oro: **los controladores no contienen reglas de negocio** y **el frontend no calcula saldos**; solo los muestra.

## 4. Estructura de carpetas

```
sistema-abonos/
├─ docs/                        Documentación
├─ db/                          Archivo SQLite local (dev)
│
├─ backend/
│  ├─ prisma/
│  │  ├─ schema.prisma          Modelo de datos
│  │  └─ migrations/            Migraciones versionadas
│  ├─ src/
│  │  ├─ config/                env, constantes, conexión
│  │  ├─ routes/                auth, clientes, creditos, abonos, reportes
│  │  ├─ controllers/           Adaptadores HTTP
│  │  ├─ services/              Reglas de negocio (saldos, mora, cuotas)
│  │  ├─ repositories/          Consultas Prisma
│  │  ├─ middlewares/           auth, roles, validación, errores
│  │  ├─ schemas/               Esquemas Zod
│  │  ├─ utils/                 dinero, fechas, respuestas
│  │  ├─ app.ts                 Configuración de Express
│  │  └─ server.ts              Arranque
│  ├─ tests/
│  ├─ .env.example
│  ├─ package.json
│  └─ tsconfig.json
│
├─ frontend/
│  ├─ src/
│  │  ├─ api/                   Cliente HTTP + endpoints tipados
│  │  ├─ components/            UI reutilizable (tablas, modales, formularios)
│  │  ├─ pages/                 Login, Dashboard, Clientes, Creditos, Abonos, Reportes
│  │  ├─ hooks/                 Hooks de datos (TanStack Query)
│  │  ├─ lib/                   Formato de dinero/fechas, validaciones
│  │  ├─ styles/                Tailwind
│  │  ├─ App.tsx                Rutas
│  │  └─ main.tsx               Entrada
│  ├─ index.html
│  ├─ package.json
│  └─ vite.config.ts
│
└─ README.md
```

## 5. Frontend: organización por módulos

- **pages/** — una página por módulo funcional; las páginas solo orquestan componentes y llaman hooks.
- **api/** — único lugar con `fetch`; tipado con los mismos DTOs que expone el backend.
- **hooks/** — TanStack Query encapsula carga, caché e invalidación (ej.: tras un abono, se invalida el crédito y el dashboard).
- **components/** — presentación pura, sin llamadas a red.
- **lib/** — `formatearDinero(centavos)`, `formatearFecha`, etc.

## 6. Comunicación y contratos

- API REST versionada: `/api/...` (v1 implícita en el MVP).
- Respuestas JSON con forma estable:

```json
{ "data": { ... }, "meta": { "page": 1, "total": 42 } }
```

- Errores uniformes:

```json
{ "error": { "code": "MONTO_EXCEDE_SALDO", "message": "El abono supera el saldo pendiente." } }
```

- Códigos HTTP: 200 OK, 201 Created, 400 validación, 401 no autenticado, 403 sin permiso, 404 no encontrado, 409 conflicto, 500 error interno.

## 7. Consistencia del dinero (crítico)

1. Todos los montos viajan y se guardan como **enteros en centavos de COP**; la UI muestra `$ 1.234.567` con `Intl.NumberFormat('es-CO')`.
2. El saldo **no se guarda como campo editable**; se calcula como `monto_total - SUM(abonos)` o se actualiza solo dentro de la transacción del abono.
3. Registrar abono = una transacción:
   - bloquear/leer crédito,
   - validar saldo,
   - insertar abono,
   - actualizar estado (`PENDIENTE` / `PARCIAL` / `PAGADO` / `EN_MORA`),
   - commit.
4. Los tests de `services` cubren: abono exacto, abono parcial, sobrepago, abono en crédito pagado, redondeo.

## 8. Endpoints principales

```
POST   /api/auth/login
GET    /api/clientes?buscar&page
POST   /api/clientes
GET    /api/clientes/:id
PUT    /api/clientes/:id

GET    /api/creditos?clienteId&estado
POST   /api/creditos
GET    /api/creditos/:id
POST   /api/creditos/:id/abonos
GET    /api/creditos/:id/abonos

GET    /api/reportes/resumen
GET    /api/reportes/cartera
GET    /api/reportes/abonos?desde&hasta
GET    /api/reportes/ganancias-perdidas?desde&hasta
GET    /api/reportes/morosos?diasMinimos
GET    /api/reportes/estado-cuenta/:clienteId
```

Los endpoints de reportes aceptan `formato=csv|pdf|json`. El cálculo vive en `services/reportes.ts` y es el mismo para pantalla y descarga.

## 9. Entornos

| Entorno | Frontend | Backend | BD |
|---|---|---|---|
| Desarrollo | Vite `localhost:5173` | Express `localhost:3000` | SQLite `db/dev.db` |
| Producción | Vercel/Netlify | Render/Railway | PostgreSQL (Neon/Supabase) |

Variables de entorno en `backend/.env` (nunca en el repositorio): `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN`.
