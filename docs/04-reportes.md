# Reportes, Ganancias y Pérdidas

## 1. Resumen financiero (dashboard)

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
| **Balance** | `Ganancia realizada − Pérdida realizada` |
| **Utilidad proyectada** | `Ganancia realizada + Ganancia potencial − Pérdida potencial` |
| Abonos del mes | `Σ abonos.monto` con fecha del mes actual |
| Clientes en mora | créditos `EN_MORA` agrupados por cliente |

### Fórmulas por crédito

```
total        = montoCapital + montoInteres
abonado      = Σ abonos.monto
saldo        = total − abonado
% cobrado    = abonado / total            (0 a 1)
% pendiente  = saldo / total              (0 a 1)

gananciaRealizada  = round(montoInteres × % cobrado)
gananciaPendiente  = montoInteres − gananciaRealizada
```

> El interés se reconoce **proporcionalmente** a lo cobrado. Así la ganancia nunca supera el interés real del crédito y no se cuenta dinero que aún no entró.

### Definiciones acordadas

- **Ganancia realizada:** interés efectivamente cobrado.
- **Ganancia potencial:** interés que falta por cobrar en créditos activos.
- **Pérdida realizada:** capital de créditos marcados `CASTIGADO` (incobrables) que no se recuperó.
- **Pérdida potencial:** saldo pendiente de créditos `EN_MORA` por más de 90 días.
- **Balance:** resultado real del negocio a la fecha.

## 2. Reportes descargables

Todos se generan en el backend y se descargan desde el frontend con `?formato=csv` o `?formato=pdf`.

| Reporte | Contenido | Formatos |
|---|---|---|
| Cartera | Cliente, crédito, capital, interés, total, abonado, saldo, estado | CSV, PDF |
| Abonos por período | Fecha, cliente, crédito, monto, método, registrado por | CSV, PDF |
| Estado de cuenta | Por cliente: créditos, abonos, saldo, ganancia generada | PDF |
| Resumen financiero | Todos los indicadores de la sección 1 + detalle por crédito | CSV, PDF |
| Morosos | Clientes con cuotas vencidas, días de atraso, saldo | CSV, PDF |

### Detalles de implementación

- **CSV:** generado como texto (UTF-8 con BOM para Excel), separador `;` y montos en pesos sin decimales. Cabecera con nombre del reporte, fecha de generación y filtros aplicados.
- **PDF:** generado con **PDFKit**; encabezado con logo/nombre del negocio, tabla, totales y pie con fecha y usuario que descargó.
- Los totales del archivo deben ser **idénticos** a los de pantalla (misma función de cálculo en `services/reportes.ts`).
- Nombres de archivo: `cartera_2026-12-17.csv`, `abonos_2026-12-01_2026-12-17.pdf`.

## 3. Endpoints de reportes

```
GET /api/reportes/resumen?desde&hasta
GET /api/reportes/cartera?estado&clienteId
GET /api/reportes/abonos?desde&hasta&clienteId
GET /api/reportes/ganancias-perdidas?desde&hasta
GET /api/reportes/morosos?diasMinimos=30
GET /api/reportes/estado-cuenta/:clienteId
```

Todos aceptan `formato=csv|pdf|json` (por defecto `json` para la UI).

## 4. Reglas contables

1. Un abono **nunca** genera ganancia mayor al interés del crédito.
2. Créditos `CASTIGADO` no siguen sumando ganancia potencial.
3. Si un crédito castigado se recupera después, se registra el abono y la pérdida realizada se ajusta automáticamente.
4. Los reportes por rango de fechas filtran por `abono.fecha`, no por `creadoEn`.
5. Redondeo: siempre al peso más cercano (`Math.round` sobre centavos) y el ajuste se aplica una sola vez al total del crédito.
