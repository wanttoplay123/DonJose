# Plan de Desarrollo — Sistema de Abonos (COP)

## 1. Objetivo y alcance

Aplicación web para registrar **clientes**, sus **deudas/créditos** y los **abonos** que realizan, en **pesos colombianos (COP)**, con cálculo automático de saldos, intereses, mora, **ganancias/pérdidas** y **descarga de reportes**.

### Incluido en la versión 1 (MVP)

- Login con usuarios y roles (administrador / cobrador).
- CRUD de clientes (nombre, documento, teléfono, dirección, notas).
- Registro de créditos: capital, **interés como campo adicional** (monto y/o porcentaje), fecha, número de cuotas.
- Registro de abonos: pago parcial o total, con fecha, método de pago y comprobante opcional.
- Cálculo automático de: saldo pendiente, total abonado, cuotas vencidas y estado (al día / en mora / pagado / castigado).
- **Resumen financiero:** capital prestado, total por cobrar, total abonado, cartera pendiente, **ganancia realizada, ganancia potencial, pérdida realizada, pérdida potencial y balance**.
- Historial cronológico por cliente y por crédito.
- Reportes: cartera, abonos por período, estado de cuenta, resumen de ganancias/pérdidas.
- **Descarga de reportes en CSV y PDF.**

### Fuera de alcance (fase 2)

- Facturación fiscal / integración con impuestos (DIAN).
- Multi-sucursal y multi-moneda.
- Notificaciones automáticas por WhatsApp/SMS/email.
- App móvil nativa (la web será responsive y usable desde el celular).
- Pasarela de pagos en línea.

---

## 2. Lenguaje y stack tecnológico

### Recomendación: **TypeScript** en todo el proyecto

Un solo lenguaje para frontend y backend reduce contexto y errores. TypeScript aporta tipado estático, autocompletado y detección temprana de errores — clave en un sistema que maneja dinero.

| Capa | Tecnología | Por qué |
|---|---|---|
| Frontend | React 18 + Vite | Estándar de la industria, rápido, gran ecosistema |
| Lenguaje frontend | TypeScript | Tipado, menos bugs en cálculos de dinero |
| Estilos | TailwindCSS | UI rápida, responsive, sin CSS disperso |
| Estado del servidor | TanStack Query | Caché, reintentos y sincronización automática |
| Gráficos | Recharts | Dashboard de cartera, abonos y ganancias |
| Backend | Node.js 20 LTS + Express | Simple, maduro, mismo lenguaje que frontend |
| Validación | Zod | Validar todo dato que entra a la API |
| ORM | Prisma | Migraciones, tipado y consultas seguras |
| Base de datos (dev) | SQLite | Cero configuración, archivo local |
| Base de datos (prod) | PostgreSQL | Robusto, transacciones, gratuito en Neon/Supabase |
| Autenticación | JWT + bcrypt | Sesiones sin estado, contraseñas hasheadas |
| Exportación | CSV nativo + PDFKit | Descarga de reportes sin servicios externos |
| Tests | Vitest + Supertest + Playwright | Unitarios, integración de API y E2E |
| Deploy frontend | Vercel / Netlify | Gratis para empezar, despliegue con Git |
| Deploy backend | Render / Railway | Plan gratuito/económico |
| Deploy BD | Neon / Supabase | PostgreSQL gestionado gratuito |

### Alternativa si preferís Python

Backend con **FastAPI + SQLAlchemy + Pydantic**, misma arquitectura y misma API REST. El frontend no cambia. Recomendado solo si ya tenés experiencia en Python; si no, TypeScript es la opción más directa.

### Dinero: pesos colombianos (COP)

- Se guarda internamente en **centavos (enteros)**: `$ 1.234.567` → `123456700`.
- La interfaz muestra **sin decimales** con formato colombiano: `$ 1.234.567` (`Intl.NumberFormat('es-CO')`).
- Nunca usar `float` para montos; evita errores de redondeo acumulados.
- Los intereses se redondean al peso al crear el crédito y se guardan como monto fijo en centavos.

---

## 3. Arquitectura del programa (resumen)

Arquitectura **cliente-servidor** con **SPA + API REST** y backend en **capas**:

```
Navegador (React SPA)
        │  HTTP/JSON (JWT)
        ▼
┌─────────────────────────────┐
│  API REST (Express)         │
│  routes → middlewares       │
│  → controllers → services   │
│  → repositories → Prisma    │
└─────────────────────────────┘
        │
        ▼
   SQLite / PostgreSQL
```

- **Frontend:** páginas por módulo (auth, clientes, créditos, abonos, reportes), una capa `api/` centralizada y componentes reutilizables.
- **Backend:** la lógica de negocio (saldos, intereses, mora, ganancias/pérdidas) vive en `services/`, nunca en los controladores ni en el frontend.
- **Transacciones:** cada abono se registra dentro de una transacción de base de datos para evitar condiciones de carrera y sobrepagos.
- **Reportes:** se generan en el backend y se descargan como CSV o PDF.

Detalle completo en [02-arquitectura.md](02-arquitectura.md). Fórmulas de ganancias/pérdidas en [04-reportes.md](04-reportes.md).

---

## 4. Fases de desarrollo (estimación: 1 desarrollador)

| Fase | Entregable | Duración |
|---|---|---|
| **0. Setup** | Repositorio, estructura, linting, Prisma, CI básico | 2–3 días |
| **1. Auth + Clientes** | Login, roles, CRUD y búsqueda de clientes | 1 semana |
| **2. Créditos y cuotas** | Crear deuda con interés, generar cuotas, listado y detalle | 1–1.5 semanas |
| **3. Abonos** | Registrar abono, cálculo de saldo, estados, historial | 1 semana |
| **4. Reportes y finanzas** | Dashboard, ganancias/pérdidas, cartera, exportación CSV/PDF | 1.5 semanas |
| **5. Calidad y deploy** | Tests E2E, seguridad, backups, despliegue productivo | 1 semana |

**Total: ~6 semanas** a tiempo completo. Con 2 desarrolladores (uno front, uno back) se reduce a **4 semanas**.

### Detalle por fase

**Fase 0 — Setup**
- Crear monorepo (`backend/`, `frontend/`, `docs/`).
- Configurar TypeScript estricto, ESLint/Prettier, variables de entorno.
- Inicializar Prisma con SQLite y primera migración.
- Scripts `dev`, `build`, `test`.

**Fase 1 — Autenticación y clientes**
- Registro/login, hash de contraseñas, JWT, middleware de autorización por rol.
- CRUD de clientes + búsqueda por nombre/documento + paginación.
- Validaciones con Zod y mensajes de error claros.

**Fase 2 — Créditos y cuotas**
- Crear crédito: capital, **interés adicional** (porcentaje y/o monto), fecha inicial y nº de cuotas.
- Cálculo automático del interés y del total a pagar; generación del plan de cuotas.
- Vista de detalle: datos del crédito, cuotas, estado de cada una.

**Fase 3 — Abonos (núcleo del sistema)**
- Registrar abono contra un crédito (monto, fecha, método, nota).
- Validar: monto > 0 y monto ≤ saldo pendiente.
- Actualizar saldo y estado del crédito dentro de una transacción.
- Historial de abonos con filtros por fecha y cliente.

**Fase 4 — Reportes y resumen financiero**
- Dashboard con tarjetas: capital prestado, total por cobrar, total abonado, cartera pendiente.
- Tarjetas de **ganancia realizada, ganancia potencial, pérdida realizada, pérdida potencial y balance**.
- Reportes: cartera, abonos por rango, estado de cuenta por cliente, resumen financiero.
- **Descarga en CSV y PDF** de cada reporte.
- Gráficos: abonos por mes, cartera por estado.

**Fase 5 — Calidad y despliegue**
- Tests unitarios de cálculos (saldo, interés, ganancia, mora, redondeo) y de integración de endpoints.
- Un flujo E2E: crear cliente → crédito con interés → abono → verificar saldo y ganancia.
- Checklist de seguridad (ver sección 6), backups automáticos de la BD.
- Deploy: frontend en Vercel, backend en Render, PostgreSQL en Neon. Dominio y HTTPS.

---

## 5. Criterios de aceptación del MVP

1. Un cobrador puede registrar un cliente y una deuda con interés en menos de 2 minutos.
2. Al registrar un abono, el saldo se actualiza al instante y no puede quedar negativo.
3. El historial muestra todos los abonos con fecha, monto y usuario que los registró.
4. El reporte de cartera coincide exactamente con la suma de saldos (probado con tests).
5. **La ganancia realizada coincide con la suma de intereses proporcionalmente cobrados** (probado con tests).
6. **Cada reporte se descarga en CSV y en PDF** con los mismos totales que se ven en pantalla.
7. La app funciona en celular (responsive) y en desktop.
8. Datos protegidos: sin acceso sin login; cada rol ve solo lo que le corresponde.

---

## 6. Seguridad

- Contraseñas con **bcrypt** (nunca en texto plano).
- **JWT** con expiración corta + refresh token; token en cookie `httpOnly` o header `Authorization`.
- Validación de entrada con **Zod** en todos los endpoints.
- **Rate limiting** en login y endpoints sensibles.
- **Helmet** + CORS restringido al dominio del frontend.
- Roles: `ADMIN` (todo) y `COBRADOR` (clientes y abonos, sin borrar).
- Registro de auditoría: quién creó/modificó cada abono.
- Backups diarios de la base de datos en producción.

---

## 7. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Sobrepago o saldo negativo | Validación en `services` + transacción atómica + tests |
| Errores de redondeo con dinero | Guardar centavos como enteros; redondear interés al crear el crédito |
| Ganancias mal calculadas | Fórmula única en `services`, nunca en el frontend; tests con casos conocidos |
| Concurrencia (dos cobradores abonando a la vez) | Transacción con bloqueo a nivel de fila en PostgreSQL |
| Pérdida de datos | Backups automáticos diarios + exportación CSV |
| Zona horaria en fechas de pago | Guardar UTC; mostrar en zona `America/Bogota` |
| Alcance creciente ("agregale WhatsApp...") | Congelar alcance del MVP; lo demás va a fase 2 |

---

## 8. Próximos pasos

1. Confirmar reglas de interés: ¿porcentaje fijo sobre capital? ¿interés mensual? ¿mora por atraso?
2. Confirmar qué se considera **pérdida** (créditos castigados o mora > 90 días).
3. Aprobar el stack (TypeScript) y el alcance del MVP.
4. Ejecutar Fase 0 (setup del proyecto).
5. Definir datos de prueba reales (clientes/créditos de ejemplo) para validar la UI temprano.
