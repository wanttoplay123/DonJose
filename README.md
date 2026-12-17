# Sistema de Abonos (Web)

Aplicación web para gestionar clientes, deudas/créditos y abonos (pagos parciales o totales), con cálculo automático de saldos y reportes de cartera.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/01-plan-desarrollo.md](docs/01-plan-desarrollo.md) | Plan completo: alcance, stack, fases, tiempos, riesgos |
| [docs/02-arquitectura.md](docs/02-arquitectura.md) | Arquitectura del programa, capas y estructura de carpetas |
| [docs/03-modelo-datos.md](docs/03-modelo-datos.md) | Entidades, relaciones, reglas de negocio y esquema Prisma |
| [docs/04-reportes.md](docs/04-reportes.md) | Ganancias/pérdidas, fórmulas, reportes y descargas CSV/PDF |

## Stack (resumen)

- **Frontend:** React + Vite + TypeScript + TailwindCSS (responsive para celular)
- **Backend:** Node.js + Express + TypeScript + Prisma
- **Base de datos:** SQLite (desarrollo) → PostgreSQL (producción)
- **Autenticación:** JWT + bcrypt
- **Moneda:** pesos colombianos (COP), montos en centavos enteros
- **Reportes:** dashboard de ganancias/pérdidas + descarga CSV/PDF

## Estructura del proyecto

```
sistema-abonos/
├─ docs/          Documentación del proyecto
├─ backend/       API REST (Node + Express + Prisma)
├─ frontend/      SPA (React + Vite)
└─ db/            Base de datos local (SQLite en desarrollo)
```

## Puesta en marcha

```bash
# Backend (puerto 3000)
cd backend
npm install
npm run prisma:migrate   # crea db/dev.db
npm run seed             # limpia y crea los 6 casos de ejemplo (todos los estados)
npm run dev

# Frontend (puerto 5173, /api proxied al backend)
cd frontend
npm install
npm run dev
```

Abrí http://localhost:5173

### Usuarios de prueba

| Usuario | Contraseña | Rol |
|---|---|---|
| `admin@abonos.co` | `Admin123*` | ADMIN |
| `cobrador@abonos.co` | `Cobrador123*` | COBRADOR |

### Datos de ejemplo (`npm run seed` borra todo y crea 6 casos)

| Cliente | Crédito | Estado resultante | Cubre |
|---|---|---|---|
| María Gómez | $1.000.000 + 20% ($200.000), 4 cuotas, 2 abonos | PARCIAL | interés por porcentaje y abonos parciales |
| Carlos Pérez | $500.000 + 15% ($75.000), 3 cuotas, abono $100.000, mora > 90 días | EN_MORA | pérdida potencial |
| Ana Rodríguez | $800.000 + 25% ($200.000), abono $200.000, castigado | CASTIGADO | pérdida realizada (capital no recuperado) |
| Luis Martínez | $600.000 + 10% ($60.000), 6 cuotas, sin abonos | PENDIENTE | crédito nuevo sin pagos |
| Sofía Herrera | $300.000, interés 0%, 1 cuota, pago total | PAGADO | crédito sin interés |
| Jorge Ramírez | $450.000 + interés manual $50.000, 3 cuotas, abono $166.667 | PARCIAL | interés manual y cuotas no exactas |

`npm run db:reset` (en `backend/`) borra la base, reaplica migraciones y deja las tablas vacías; después ejecutar `npm run seed`.

### Tests y build

```bash
cd backend && npm test && npm run build
cd frontend && npm run build
```

## Estado

- [x] **Fase 0 — Setup:** monorepo, TypeScript estricto, Prisma + SQLite (`db/dev.db`), seed de ejemplo.
- [x] **Fase 1 — Auth + Clientes:** login JWT, roles ADMIN/COBRADOR, CRUD de clientes con búsqueda, paginación y borrado lógico.
- [x] **Fase 2 — Créditos y cuotas:** creación con interés adicional (monto fijo congelado), generación de cuotas, detalle con progreso.
- [x] **Fase 3 — Abonos:** registro transaccional con validación de sobrepago, recálculo de saldo, cuotas y estados; castigo de créditos (ADMIN).
- [x] **Fase 4 — Reportes y finanzas:** dashboard de cartera y ganancias/pérdidas, **Resultado total**, filtro de ganancias y pérdidas por día, semana, mes, trimestre, semestre, año o rango personalizado, reportes de cartera, abonos, morosos, estado de cuenta y resumen financiero, **descarga en CSV y PDF** (con el período activo), y **diseño responsive para celulares** (tarjetas en móvil, controles táctiles y descargas filtradas).
- [ ] **Fase 5 — Calidad y deploy:** pruebas automáticas listas (59 en 5 archivos; `npm test`); pendiente despliegue a producción (Vercel/Render/Neon) y backups automáticos.
