# Reportes, Ganancias y Pérdidas

## 1. Resumen financiero (dashboard y Reportes)

Tarjetas principales del inicio, siempre calculadas en el backend:

| Indicador | Fórmula |
|---|---|
| Capital prestado | `Σ creditos.montoCapital` |
| Total por cobrar | `Σ creditos.montoTotal` |
| Total abonado | `Σ abonos.monto` |
| Cartera pendiente | `Total por cobrar − Total abonado` |
| **Ganancia realizada** | `Σ (montoInteres × % cobrado)` de cada crédito |
| **Ganancia potencial** | `Σ (montoInteres × % pendiente)` de cada crédito |
| **Pérdida realizada** | `Σ capital no recuperado de créditos CASTIGADO` |
| **Pérdida potencial** | `Σ saldo de créditos EN_MORA con más de 90 días` |
| **Balance / Resultado total** | `Ganancia realizada − Pérdida realizada` |
| **Utilidad proyectada** | `Ganancia realizada + Ganancia potencial − Pérdida potencial` |
| Abonos del mes | `Σ abonos.monto` con fecha del mes actual |
| Clientes en mora | créditos `EN_MORA` agrupados por cliente |

### Resultado total en la pantalla de Reportes

La página **Reportes** muestra una sección **Resultado total** con:

- Ganancia realizada, Pérdida realizada, Resultado total (balance) y Utilidad proyectada.
- Capital prestado, Total por cobrar, Total abonado, Cartera pendiente, Ganancia potencial y Pérdida potencial.
- El pie de la tabla de detalle repite el **Resultado total** y la **Utilidad proyectada**.

Con el filtro en **Todo** (valor por defecto), estas cifras coinciden exactamente con el dashboard.
Con un período activo, las tarjetas se recalculan para ese período (ver sección 2).

### Fórmulas por crédito

```
total        = montoCapital + montoInteres
abonado      = Σ abonos.monto
saldo        = total − abonado
% cobrado    = abonado / total            (0 a 1)
% pendiente  = saldo / total              (0 a 1)

gananciaRealizada  = min(montoInteres, round(montoInteres × % cobrado))
gananciaPendiente  = montoInteres − gananciaRealizada
capitalNoRecuperado = round(montoCapital × saldo / total)   (solo CASTIGADO)
perdidaRealizada   = capitalNoRecuperado                    (solo CASTIGADO)
perdidaPotencial   = saldo                                  (EN_MORA con > 90 días)
```

> El interés se reconoce **proporcionalmente** a lo cobrado. Así la ganancia nunca supera el interés real del crédito y no se cuenta dinero que aún no entró.

### Definiciones acordadas

- **Ganancia realizada:** interés efectivamente cobrado.
- **Ganancia potencial:** interés que falta por cobrar en créditos activos.
- **Pérdida realizada:** capital de créditos marcados `CASTIGADO` (incobrables) que no se recuperó.
- **Pérdida potencial:** saldo pendiente de créditos `EN_MORA` por más de 90 días.
- **Balance / Resultado total:** ganancia realizada − pérdida realizada.

## 2. Filtro avanzado de ganancias y pérdidas por período

Disponible en **Reportes** y en `GET /api/reportes/ganancias-perdidas`. Aplica al
**Resultado total**, al **detalle por crédito** y a las descargas **CSV/PDF** de
Ganancias y pérdidas.

### Períodos disponibles

| `periodo` | Qué abarca | Ejemplo de etiqueta |
|---|---|---|
| `todo` | Todo el histórico (por defecto) | Todo el histórico |
| `dia` | Día calendario de `fecha` | Día · 17 dic 2026 |
| `semana` | Semana de lunes a domingo que contiene `fecha` | Semana del 14 al 20 dic 2026 |
| `mes` | Mes calendario de `fecha` | Mes · diciembre 2026 |
| `trimestre` | Trimestre calendario (ene–mar, abr–jun, jul–sep, oct–dic) | 4.º trimestre 2026 (oct–dic) |
| `semestre` | Semestre calendario (ene–jun o jul–dic) | 2.º semestre 2026 (jul–dic) |
| `anio` | Año calendario de `fecha` | Año 2026 |
| `personalizado` | Rango inclusivo `desde` a `hasta` | Del 1 dic 2026 al 17 dic 2026 |

- `fecha`, `desde` y `hasta` usan formato `YYYY-MM-DD`.
- Todos los cortes se calculan en **hora de Colombia (`America/Bogota`, UTC-5)**.
- `fecha` es una fecha de referencia dentro del período; en la UI se puede navegar con
  **Anterior / Siguiente / Hoy**.
- `personalizado` exige `desde` y `hasta` con `desde <= hasta`.
- Un período futuro solo muestra los movimientos ya registrados hasta el momento de la consulta.

### Cómo se calcula cada cifra con un período activo

El reporte combina **movimiento del período** y **saldos al cierre**:

| Campo | Significado |
|---|---|
| `abonado` | Abonos con fecha dentro del período (`desde <= fecha <= corte`) |
| `gananciaRealizada` | Interés reconocido por los abonos del período |
| `perdidaRealizada` | Capital no recuperado de créditos castigados dentro del período |
| `abonadoAcumulado` | Todos los abonos del crédito con fecha hasta el corte |
| `saldo` / `carteraPendiente` | Saldo pendiente al cierre (`total − abonadoAcumulado`) |
| `gananciaPendiente` / `gananciaPotencial` | Interés aún no reconocido al cierre (0 si ya está castigado) |
| `perdidaPotencial` | Saldo al cierre de créditos `EN_MORA` con más de 90 días al corte |
| `balance` | `gananciaRealizada − perdidaRealizada` del período |
| `utilidadProyectada` | `gananciaRealizada + gananciaPotencial − perdidaPotencial` |

Fórmulas del reconocimiento por período:

```
abonadoAcumulado = min(Σ abonos.fecha ≤ corte, total)
abonadoPrevio    = min(Σ abonos.fecha < desde, total)     (0 si es "todo")
abonadoPeriodo   = abonadoAcumulado − abonadoPrevio

gananciaAcumulada = min(interés, round(interés × abonadoAcumulado / total))
gananciaPrevia    = min(interés, round(interés × abonadoPrevio / total))
gananciaRealizada = max(0, gananciaAcumulada − gananciaPrevia)

corte = mínimo(ahora, último instante del período)
```

- Solo se incluyen créditos con `fechaInicio <= corte`.
- El estado (`PENDIENTE`, `PARCIAL`, `EN_MORA`, `PAGADO`, `CASTIGADO`) se evalúa
  **a la fecha de corte**; un castigo posterior al corte no afecta un reporte histórico.
- En un crédito castigado dentro del período, `gananciaPendiente = 0` y
  `perdidaRealizada = capitalNoRecuperado`.
- Identidades siempre válidas:
  - `balance = gananciaRealizada − perdidaRealizada`
  - `utilidadProyectada = gananciaRealizada + gananciaPotencial − perdidaPotencial`
  - `carteraPendiente = totalPorCobrar − abonadoAcumulado`
  - Los totales son la suma exacta de las filas.
- Con `periodo=todo`: `totalAbonado = abonadoAcumulado` y todas las cifras coinciden
  con el dashboard y con `GET /api/reportes/resumen`.

## 3. Reportes descargables

Todos se generan en el backend y se descargan desde el frontend con `?formato=csv` o `?formato=pdf`.

| Reporte | Contenido | Formatos |
|---|---|---|
| Resumen financiero | Todos los indicadores históricos del dashboard | CSV, PDF |
| Cartera | Cliente, crédito, capital, interés, total, abonado, saldo, estado | CSV, PDF |
| Ganancias y pérdidas | Filtrable por período; resumen, resultado total y detalle por crédito (incluye abonado acumulado y saldos al cierre) | CSV, PDF |
| Abonos por período | Fecha, cliente, crédito, monto, método, registrado por | CSV, PDF |
| Clientes morosos | Créditos en mora, días de atraso y saldo | CSV, PDF |
| Estado de cuenta | Por cliente: créditos, abonos, saldo y ganancia generada | CSV, PDF |

### Detalles de implementación

- **CSV:** UTF-8 con BOM para Excel, separador `;` y montos en pesos sin decimales.
  Ganancias y pérdidas agrega líneas de cabecera con el período, fecha de generación
  y la aclaración de movimiento vs. saldos al cierre.
- **PDF:** generado con **PDFKit**; encabezado, líneas de resumen con el período activo,
  tabla con totales y pie con fecha de generación.
- Los totales del archivo son **idénticos** a los de pantalla (misma función de cálculo
  en `services/reportes.service.ts`).
- Nombres de archivo: `ganancias_perdidas_mes_2026-12-17_2026-12-17.csv`,
  `ganancias_perdidas_personalizado_2026-12-01_2026-12-17_2026-12-17.pdf`.

## 4. Endpoints de reportes

```
GET /api/reportes/resumen?formato=json|csv|pdf
GET /api/reportes/cartera?formato=json|csv|pdf
GET /api/reportes/abonos?desde&hasta&clienteId&formato=json|csv|pdf
GET /api/reportes/ganancias-perdidas?periodo&fecha&desde&hasta&formato=json|csv|pdf
GET /api/reportes/morosos?diasMinimos=30&formato=json|csv|pdf
GET /api/reportes/estado-cuenta/:clienteId?formato=json|csv|pdf
```

- `formato` por defecto es `json` (usado por la UI).
- `ganancias-perdidas` acepta `periodo=todo|dia|semana|mes|trimestre|semestre|anio|personalizado`.
  Si se envían `desde` y `hasta` sin `periodo`, se interpreta como `personalizado`.
- Parámetros inválidos (fecha inexistente, rango invertido, período desconocido)
  responden `400 VALIDACION`.

## 5. Reglas contables

1. Un abono **nunca** genera ganancia mayor al interés del crédito.
2. Créditos `CASTIGADO` no siguen sumando ganancia potencial.
3. Un crédito castigado no admite nuevos abonos; la pérdida realizada queda registrada
   en el período en que ocurrió el castigo (`fechaCastigo`).
4. El reporte de abonos filtra por `abono.fecha`. Ganancias y pérdidas usa las reglas
   de período de la sección 2 (también basadas en `abono.fecha` y `fechaCastigo`).
5. Redondeo: siempre al peso más cercano (`Math.round` sobre centavos) y el ajuste se
   aplica una sola vez al total del crédito.

## 6. Uso en celular

- La interfaz es responsive desde 320 px: menú en cuadrícula, botones y campos con
  área táctil mínima de 44 px, modales en hoja inferior y tarjetas en lugar de tablas
  anchas.
- En **Reportes**, el filtro de período, el **Resultado total** y las descargas CSV/PDF
  muestran el mismo período activo. En móvil el detalle por crédito se presenta como
  tarjetas con sus totales al final, sin desplazamiento horizontal.
- Clientes, Créditos, Abonos, cuenta del cliente y detalle del crédito también usan
  tarjetas en móvil y conservan la tabla completa en pantallas medianas/grandes.
- Los campos numéricos aceptan teclado decimal (`inputMode`) y los campos de fecha
  usan el selector nativo del teléfono.
