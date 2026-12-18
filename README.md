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
- **Base de datos:** PostgreSQL (Supabase en producción, PostgreSQL local en desarrollo)
- **Autenticación:** JWT + bcrypt
- **Moneda:** pesos colombianos (COP), montos en centavos enteros
- **Reportes:** dashboard de ganancias/pérdidas + descarga CSV/PDF

## Estructura del proyecto

```
sistema-abonos/
├─ docs/          Documentación del proyecto
├─ backend/       API REST (Node + Express + Prisma)
├─ frontend/      SPA (React + Vite)
├─ render.yaml    Blueprint de despliegue (API + sitio estático)
└─ db/            Base de datos local (SQLite, legado — ya no se usa)
```

## Puesta en marcha

```bash
# 1. Base de datos: crear el esquema en PostgreSQL
cd backend
cp .env.example .env      # editar DATABASE_URL con tu PostgreSQL
npm install
npm run prisma:migrate    # aplica prisma/migrations (PostgreSQL)
npm run seed              # limpia y crea los 6 casos de ejemplo (todos los estados)

# 2. Backend (puerto 3000)
npm run dev

# 3. Frontend (puerto 5173, /api proxied al backend)
cd ../frontend
cp .env.example .env      # VITE_API_URL vacío = usar proxy de Vite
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

## Despliegue a producción (Supabase + Render)

Arquitectura: **2 servicios** definidos en [`render.yaml`](render.yaml).

| Servicio | Tipo en Render | Contenido |
|---|---|---|
| `sistema-abonos-api` | Web Service (Node) | Express + Prisma, escucha en el puerto asignado por Render |
| `sistema-abonos-web` | Static Site | build de Vite (`dist/`) con reescritura SPA `/* → /index.html` |

### 1. Base de datos en Supabase

1. Crear proyecto en Supabase → **Connect → Session pooler** (puerto `5432`).
2. Copiar la URI. Formato:

```
postgresql://postgres.<ref>:<pass>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
```

> Se usa el *session pooler*, no el *transaction pooler* (`:6543`): Prisma prepara
> sentencias y el transaction pooler las rompe.

### 2. Subir el código a GitHub

```bash
git add -A
git commit -m "feat: despliegue a producción (Supabase + Render)"
git remote add origin https://github.com/<usuario>/<repo>.git
git push -u origin main
```

### 3. Crear los servicios en Render

**Dashboard → New → Web Service** (la API):

| Campo | Valor |
|---|---|
| Root directory | `backend` |
| Build command | `npm ci --include=dev && npx prisma generate && npm run build` |
| Start command | `npx prisma migrate deploy && npm start` |
| Health check path | `/api/health` |

> `--include=dev` es obligatorio: Render inyecta `NODE_ENV=production` durante el
> build y sin esa bandera `npm ci` omite los `devDependencies`, lo que rompe `tsc`
> con `error TS2688: Cannot find type definition file for 'node'`.
>
> Las migraciones van en el **start command**, no en el build: el entorno de build
> de Render no alcanza la base de datos y `prisma migrate deploy` muere con
> `P1001: Can't reach database server`. En el arranque sí hay conectividad.

**Dashboard → New → Static Site** (el frontend):

| Campo | Valor |
|---|---|
| Root directory | `frontend` |
| Build command | `npm ci --include=dev && npm run build` |
| Publish directory | `dist` |

Las migraciones corren **al final del build** porque Render no ejecuta el
*pre-deploy command* en instancias del plan gratis. `prisma migrate deploy` solo
aplica migraciones pendientes (nunca borra datos).

### 4. Variables de entorno

| Servicio | Variable | Valor |
|---|---|---|
| API | `DATABASE_URL` | URI del session pooler de Supabase |
| API | `CORS_ORIGIN` | URL pública del frontend, p. ej. `https://sistema-abonos-web.onrender.com` |
| API | `JWT_SECRET` | generado por Render (`generateValue`) |
| API | `NODE_ENV` | `production` |
| WEB | `VITE_API_URL` | URL pública de la API, **sin barra final** |

> `VITE_API_URL` y `CORS_ORIGIN` se definen **después** de crear los dos
> servicios, porque cada uno necesita la URL del otro.

### 5. Cargar los datos

```bash
cd backend
DATABASE_URL="<uri-supabase>" npm run seed
```

`seed` **borra todas las tablas** y crea los 6 casos de ejemplo. Ejecutarlo una
sola vez; nunca en cada deploy.

### 6. Verificación

- `GET /api/health` → `{"status":"ok",...}`
- Login `admin@abonos.co` / `Admin123*`
- Abrir `/clientes/1` directamente (prueba del reescritor SPA)
- Descargar un CSV/PDF (valida CORS + `Content-Disposition`)

### Errores comunes de deploy

| Error en el log | Causa | Solución |
|---|---|---|
| `TS2688: Cannot find type definition file for 'node'` | `npm ci` omitió los devDependencies por `NODE_ENV=production` | Build command con `--include=dev` |
| `Environment variable not found: DATABASE_URL` | Falta la variable en Render | Settings → Environment → agregarla |
| `P1001: Can't reach database server` **durante el build** | El entorno de build de Render no alcanza la base | Mover `prisma migrate deploy` al **start command** |
| `P1001` en el arranque / `P1000 Authentication failed` | Contraseña incorrecta o transaction pooler (`:6543`) | Resetear contraseña en Supabase y usar puerto `5432` |
| Pantalla blanca, error de JSON en consola | `VITE_API_URL` vacío o con barra final | Apuntar a la URL de la API **sin** `/` al final |

## Estado

- [x] **Fase 0 — Setup:** monorepo, TypeScript estricto, Prisma + SQLite (`db/dev.db`), seed de ejemplo.
- [x] **Fase 1 — Auth + Clientes:** login JWT, roles ADMIN/COBRADOR, CRUD de clientes con búsqueda, paginación y borrado lógico.
- [x] **Fase 2 — Créditos y cuotas:** creación con interés adicional (monto fijo congelado), generación de cuotas, detalle con progreso.
- [x] **Fase 3 — Abonos:** registro transaccional con validación de sobrepago, recálculo de saldo, cuotas y estados; castigo de créditos (ADMIN).
- [x] **Fase 4 — Reportes y finanzas:** dashboard de cartera y ganancias/pérdidas, **Resultado total**, filtro de ganancias y pérdidas por día, semana, mes, trimestre, semestre, año o rango personalizado, reportes de cartera, abonos, morosos, estado de cuenta y resumen financiero, **descarga en CSV y PDF** (con el período activo), y **diseño responsive para celulares** (tarjetas en móvil, controles táctiles y descargas filtradas).
- [ ] **Fase 5 — Calidad y deploy:** pruebas automáticas listas (59 en 5 archivos; `npm test`); pendiente el despliegue a Supabase + Render (ver sección anterior) y backups automáticos.
