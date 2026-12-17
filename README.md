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

- **Frontend:** React + Vite + TypeScript + TailwindCSS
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
npm run seed             # datos de ejemplo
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
- [x] **Fase 4 — Reportes y finanzas:** dashboard de cartera y ganancias/pérdidas, reportes de cartera, abonos, morosos, estado de cuenta y resumen financiero, **descarga en CSV y PDF**.
- [ ] **Fase 5 — Calidad y deploy:** tests automáticos listos (33); pendiente despliegue a producción (Vercel/Render/Neon) y backups automáticos.
