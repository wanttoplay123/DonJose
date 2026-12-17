# Modelo de Datos

Todos los montos están en **centavos de peso colombiano (COP)**, como enteros. La UI muestra `$ 1.234.567` sin decimales.

## 1. Entidades

### Usuario
| Campo | Tipo | Notas |
|---|---|---|
| id | UUID/int | PK |
| nombre | texto | |
| email | texto único | login |
| passwordHash | texto | bcrypt |
| rol | enum | `ADMIN` \| `COBRADOR` |
| activo | booleano | soft disable |
| creadoEn | fecha | |

### Cliente
| Campo | Tipo | Notas |
|---|---|---|
| id | UUID/int | PK |
| nombre | texto | obligatorio |
| documento | texto único | cédula |
| telefono | texto | opcional |
| direccion | texto | opcional |
| notas | texto | opcional |
| activo | booleano | borrado lógico |
| creadoEn | fecha | |

### Credito (deuda)
| Campo | Tipo | Notas |
|---|---|---|
| id | UUID/int | PK |
| clienteId | FK → Cliente | |
| montoCapital | entero (centavos) | dinero prestado |
| interesPorcentaje | decimal(5,2) | campo adicional, opcional (ej. 20.00) |
| montoInteres | entero (centavos) | interés calculado y congelado al crear |
| montoTotal | entero (centavos) | `montoCapital + montoInteres` |
| fechaInicio | fecha | |
| numeroCuotas | entero | 1 = pago único |
| estado | enum | `PENDIENTE` \| `PARCIAL` \| `PAGADO` \| `EN_MORA` \| `CASTIGADO` |
| creadoPorId | FK → Usuario | auditoría |
| creadoEn | fecha | |

> El interés se guarda como **monto fijo** (`montoInteres`), no se recalcula después. Si cambia la tasa, solo afecta créditos nuevos. `interesPorcentaje` queda como referencia histórica.

### Cuota
| Campo | Tipo | Notas |
|---|---|---|
| id | UUID/int | PK |
| creditoId | FK → Credito | |
| numero | entero | 1..n |
| monto | entero (centavos) | incluye capital + interés prorrateado |
| fechaVencimiento | fecha | |
| estado | enum | `PENDIENTE` \| `PAGADA` \| `VENCIDA` |

### Abono (pago)
| Campo | Tipo | Notas |
|---|---|---|
| id | UUID/int | PK |
| creditoId | FK → Credito | |
| monto | entero (centavos) | > 0 y ≤ saldo |
| fecha | fecha | fecha real del pago |
| metodoPago | enum | `EFECTIVO` \| `TRANSFERENCIA` \| `TARJETA` \| `OTRO` |
| referencia | texto | nº comprobante, opcional |
| nota | texto | opcional |
| registradoPorId | FK → Usuario | auditoría |
| creadoEn | fecha | |

### Auditoria (opcional, recomendado)
Registro append-only: `id`, `usuarioId`, `accion`, `entidad`, `entidadId`, `detalle` (JSON), `fecha`.

## 2. Relaciones

```
Usuario 1 ─── N Credito (creadoPor)
Usuario 1 ─── N Abono   (registradoPor)
Cliente 1 ─── N Credito
Credito 1 ─── N Cuota
Credito 1 ─── N Abono
```

## 3. Esquema Prisma (referencia)

```prisma
enum Rol            { ADMIN COBRADOR }
enum EstadoCredito  { PENDIENTE PARCIAL PAGADO EN_MORA CASTIGADO }
enum EstadoCuota    { PENDIENTE PAGADA VENCIDA }
enum MetodoPago     { EFECTIVO TRANSFERENCIA TARJETA OTRO }

model Usuario {
  id           Int       @id @default(autoincrement())
  nombre       String
  email        String    @unique
  passwordHash String
  rol          Rol       @default(COBRADOR)
  activo       Boolean   @default(true)
  creadoEn     DateTime  @default(now())
  creditos     Credito[]
  abonos       Abono[]
}

model Cliente {
  id        Int       @id @default(autoincrement())
  nombre    String
  documento String    @unique
  telefono  String?
  direccion String?
  notas     String?
  activo    Boolean   @default(true)
  creadoEn  DateTime  @default(now())
  creditos  Credito[]
}

model Credito {
  id                Int           @id @default(autoincrement())
  clienteId         Int
  cliente           Cliente       @relation(fields: [clienteId], references: [id])
  montoCapital      Int           // centavos
  interesPorcentaje Float?
  montoInteres      Int           @default(0) // centavos, congelado
  montoTotal        Int           // centavos = capital + interés
  fechaInicio       DateTime
  numeroCuotas      Int           @default(1)
  estado            EstadoCredito @default(PENDIENTE)
  creadoPorId       Int
  creadoPor         Usuario       @relation(fields: [creadoPorId], references: [id])
  creadoEn          DateTime      @default(now())
  cuotas            Cuota[]
  abonos            Abono[]
}

model Cuota {
  id               Int         @id @default(autoincrement())
  creditoId        Int
  credito          Credito     @relation(fields: [creditoId], references: [id])
  numero           Int
  monto            Int         // centavos
  fechaVencimiento DateTime
  estado           EstadoCuota @default(PENDIENTE)

  @@unique([creditoId, numero])
}

model Abono {
  id              Int        @id @default(autoincrement())
  creditoId       Int
  credito         Credito    @relation(fields: [creditoId], references: [id])
  monto           Int        // centavos
  fecha           DateTime
  metodoPago      MetodoPago @default(EFECTIVO)
  referencia      String?
  nota            String?
  registradoPorId Int
  registradoPor   Usuario    @relation(fields: [registradoPorId], references: [id])
  creadoEn        DateTime   @default(now())
}
```

## 4. Reglas de negocio

1. **Saldo pendiente** = `credito.montoTotal − Σ abonos.monto`.
2. Un abono debe cumplir `0 < monto ≤ saldo`; si no, error `MONTO_INVALIDO` / `MONTO_EXCEDE_SALDO`.
3. No se permiten abonos sobre créditos `PAGADO` ni `CASTIGADO`.
4. Estado del crédito tras cada abono:
   - saldo = total → `PAGADO`
   - 0 < saldo < total → `PARCIAL`
   - sin abonos y `hoy > alguna fechaVencimiento` → `EN_MORA`
5. Cuota se marca `PAGADA` cuando la suma de abonos cubre su monto acumulado (asignación en orden de vencimiento).
6. Borrado de clientes/créditos es **lógico** (`activo = false`), nunca físico, para conservar historial.
7. Todo abono queda ligado al usuario que lo registró (auditoría).
8. Fechas en UTC en la base de datos; se muestran en zona `America/Bogota`.

## 5. Ejemplo de cálculo

Crédito: capital $1.000.000, interés 20% ($200.000), total $1.200.000, 4 cuotas de $300.000.

| Evento | Monto | Saldo | Estado | Ganancia realizada |
|---|---|---|---|---|
| Crédito creado | — | 1.200.000 | PENDIENTE | $0 |
| Abono 1 | 300.000 | 900.000 | PARCIAL | $50.000 (25% de 200.000) |
| Abono 2 | 600.000 | 300.000 | PARCIAL | $150.000 (50% acumulado) |
| Abono 3 | 300.000 | 0 | PAGADO | $200.000 (100%) |

Intento de abono tras el pago total → rechazado (`MONTO_EXCEDE_SALDO`).

Las fórmulas completas de ganancias/pérdidas están en [04-reportes.md](04-reportes.md).
