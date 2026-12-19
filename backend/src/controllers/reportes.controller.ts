import { asyncHandler } from '../utils/asyncHandler';
import {
  estadoCuentaQuerySchema,
  idSchema,
  reporteGananciasQuerySchema,
  reporteRangoQuerySchema,
} from '../schemas';
import { formatCOP } from '../utils/money';
import { ColumnaCSV, ColumnaPDF, enviarCSV, enviarPDF, generarCSV } from '../services/export.service';
import { ColumnaXLSX, enviarXLSX, fechaHoraReporte } from '../services/excel.service';
import * as reportesService from '../services/reportes.service';

type Resumen = Awaited<ReturnType<typeof reportesService.resumen>>;
type DataCartera = Awaited<ReturnType<typeof reportesService.cartera>>;
type FilaCartera = DataCartera['filas'][number];
type DataAbonos = Awaited<ReturnType<typeof reportesService.abonosReporte>>;
type FilaAbono = DataAbonos['filas'][number];
type DataGyP = Awaited<ReturnType<typeof reportesService.gananciasPerdidas>>;
type FilaGyP = DataGyP['filas'][number];
type DataMorosos = Awaited<ReturnType<typeof reportesService.morosos>>;
type FilaMoroso = DataMorosos['filas'][number];
type DataEstadoCuenta = Awaited<ReturnType<typeof reportesService.estadoCuenta>>;
type FilaEstadoCuenta = DataEstadoCuenta['creditos'][number];

interface FilaKPI {
  indicador: string;
  valor: number;
  esDinero: boolean;
  destacado?: boolean;
}

const FORMATO_CREDITO = '"#" 0';

function aPesos(centavos: number): number {
  return Math.round(centavos / 100);
}

/** Fecha del calendario de Colombia como fecha Excel (mediodía UTC para evitar desfases). */
function fechaExcel(fecha: Date | string | null | undefined): Date | null {
  if (!fecha) return null;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(fecha));
  const anio = partes.find((parte) => parte.type === 'year')?.value ?? '1970';
  const mes = partes.find((parte) => parte.type === 'month')?.value ?? '01';
  const dia = partes.find((parte) => parte.type === 'day')?.value ?? '01';
  return new Date(`${anio}-${mes}-${dia}T12:00:00.000Z`);
}

function colorEstado(estado: string): string | undefined {
  switch (estado) {
    case 'PAGADO':
      return 'FF059669';
    case 'CASTIGADO':
      return 'FFDC2626';
    case 'EN_MORA':
      return 'FFD97706';
    case 'PARCIAL':
      return 'FF0284C7';
    case 'PENDIENTE':
      return 'FF475569';
    default:
      return undefined;
  }
}

function lineaGenerado(fecha?: Date | string): string {
  return `Generado: ${fechaHoraReporte(fecha)} (hora Colombia)`;
}

const COLUMNAS_KPI_XLSX: ColumnaXLSX<FilaKPI>[] = [
  { titulo: 'Indicador', ancho: 44, valor: (fila) => fila.indicador },
  {
    titulo: 'Valor',
    ancho: 22,
    formato: (fila) => (fila.esDinero ? 'dinero' : 'entero'),
    valor: (fila) => (fila.esDinero ? aPesos(fila.valor) : fila.valor),
  },
];

function parseFechaDesde(valor?: string): Date | undefined {
  return valor ? new Date(valor) : undefined;
}

function parseFechaHasta(valor?: string): Date | undefined {
  if (!valor) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T23:59:59.999Z`) : new Date(valor);
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function fechaCorta(fecha: Date | string | null): string {
  if (!fecha) return '';
  return new Date(fecha).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
}

function filasKPI(data: Resumen): FilaKPI[] {
  return [
    { indicador: 'Capital prestado', valor: data.capitalPrestado, esDinero: true },
    { indicador: 'Total por cobrar', valor: data.totalPorCobrar, esDinero: true },
    { indicador: 'Total abonado', valor: data.totalAbonado, esDinero: true },
    { indicador: 'Cartera pendiente', valor: data.carteraPendiente, esDinero: true },
    { indicador: 'Ganancia realizada', valor: data.gananciaRealizada, esDinero: true },
    { indicador: 'Ganancia potencial', valor: data.gananciaPotencial, esDinero: true },
    { indicador: 'Pérdida realizada', valor: data.perdidaRealizada, esDinero: true },
    { indicador: 'Pérdida potencial', valor: data.perdidaPotencial, esDinero: true },
    { indicador: 'Balance', valor: data.balance, esDinero: true, destacado: true },
    { indicador: 'Utilidad proyectada', valor: data.utilidadProyectada, esDinero: true, destacado: true },
    { indicador: 'Abonos del mes', valor: data.abonosDelMes, esDinero: true },
    { indicador: 'Créditos activos', valor: data.creditosActivos, esDinero: false },
    { indicador: 'Clientes en mora', valor: data.clientesEnMora, esDinero: false },
  ];
}

export const obtenerResumen = asyncHandler(async (req, res) => {
  const { formato } = estadoCuentaQuerySchema.parse(req.query);
  const data = await reportesService.resumen();

  if (formato === 'json') {
    res.json({ data });
    return;
  }

  const filas = filasKPI(data);
  const nombre = `resumen_financiero_${hoyISO()}.${formato}`;

  if (formato === 'xlsx') {
    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Resumen',
          titulo: 'Resumen financiero',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: [lineaGenerado(data.generadoEn)],
          congelar: false,
          secciones: [
            {
              columnas: COLUMNAS_KPI_XLSX,
              filas,
              resaltar: (fila) => fila.destacado === true,
            },
          ],
        },
      ],
    });
    return;
  }

  if (formato === 'csv') {
    const columnas: ColumnaCSV<FilaKPI>[] = [
      { titulo: 'Indicador', valor: (f) => f.indicador },
      { titulo: 'Valor', valor: (f) => (f.esDinero ? Math.round(f.valor / 100) : f.valor) },
    ];
    enviarCSV(res, nombre, generarCSV(columnas, filas));
    return;
  }

  const columnas: ColumnaPDF[] = [
    { titulo: 'Indicador', ancho: 3, valor: (f: FilaKPI) => f.indicador },
    {
      titulo: 'Valor',
      ancho: 1.6,
      alinear: 'right',
      valor: (f: FilaKPI) => (f.esDinero ? formatCOP(f.valor) : String(f.valor)),
    },
  ];
  enviarPDF(res, {
    titulo: 'Resumen financiero',
    subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
    tablas: [{ columnas, filas }],
    nombreArchivo: nombre,
  });
});

export const obtenerCartera = asyncHandler(async (req, res) => {
  const { formato } = estadoCuentaQuerySchema.parse(req.query);
  const data = await reportesService.cartera();
  const totales = data.totales as unknown as FilaCartera;
  const nombre = `cartera_${hoyISO()}.${formato}`;

  if (formato === 'json') {
    res.json({ data });
    return;
  }

  if (formato === 'xlsx') {
    const columnas: ColumnaXLSX<FilaCartera>[] = [
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.creditoId ?? null },
      { titulo: 'Cliente', ancho: 28, valor: (f) => f.cliente },
      { titulo: 'Documento', ancho: 15, valor: (f) => f.documento },
      { titulo: 'Capital', formato: 'dinero', valor: (f) => aPesos(f.capital) },
      { titulo: 'Interés', formato: 'dinero', valor: (f) => aPesos(f.interes) },
      { titulo: 'Total', formato: 'dinero', valor: (f) => aPesos(f.total) },
      { titulo: 'Abonado', formato: 'dinero', valor: (f) => aPesos(f.abonado) },
      { titulo: 'Saldo', formato: 'dinero', valor: (f) => aPesos(f.saldo) },
      {
        titulo: 'Estado',
        ancho: 13,
        alinear: 'center',
        valor: (f) => f.estado,
        color: (f) => colorEstado(f.estado),
      },
    ];
    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Cartera',
          titulo: 'Reporte de cartera',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: [lineaGenerado(data.generadoEn)],
          secciones: [{ columnas, filas: data.filas, totales }],
        },
      ],
    });
    return;
  }

  if (formato === 'csv') {
    const columnas: ColumnaCSV<FilaCartera>[] = [
      { titulo: 'Crédito', valor: (f) => f.creditoId ?? '' },
      { titulo: 'Cliente', valor: (f) => f.cliente },
      { titulo: 'Documento', valor: (f) => f.documento },
      { titulo: 'Capital', valor: (f) => Math.round(f.capital / 100) },
      { titulo: 'Interés', valor: (f) => Math.round(f.interes / 100) },
      { titulo: 'Total', valor: (f) => Math.round(f.total / 100) },
      { titulo: 'Abonado', valor: (f) => Math.round(f.abonado / 100) },
      { titulo: 'Saldo', valor: (f) => Math.round(f.saldo / 100) },
      { titulo: 'Estado', valor: (f) => f.estado },
    ];
    enviarCSV(res, nombre, generarCSV(columnas, data.filas, totales));
    return;
  }

  const columnas: ColumnaPDF[] = [
    {
      titulo: 'Crédito',
      ancho: 0.6,
      valor: (f: FilaCartera) => (f.creditoId != null ? `#${f.creditoId}` : ''),
    },
    { titulo: 'Cliente', ancho: 2.2, valor: (f: FilaCartera) => f.cliente },
    { titulo: 'Documento', ancho: 1.1, valor: (f: FilaCartera) => f.documento },
    { titulo: 'Capital', ancho: 1.2, alinear: 'right', valor: (f: FilaCartera) => formatCOP(f.capital) },
    { titulo: 'Interés', ancho: 1.1, alinear: 'right', valor: (f: FilaCartera) => formatCOP(f.interes) },
    { titulo: 'Total', ancho: 1.2, alinear: 'right', valor: (f: FilaCartera) => formatCOP(f.total) },
    { titulo: 'Abonado', ancho: 1.2, alinear: 'right', valor: (f: FilaCartera) => formatCOP(f.abonado) },
    { titulo: 'Saldo', ancho: 1.2, alinear: 'right', valor: (f: FilaCartera) => formatCOP(f.saldo) },
    { titulo: 'Estado', ancho: 1, valor: (f: FilaCartera) => f.estado },
  ];
  enviarPDF(res, {
    titulo: 'Reporte de cartera',
    subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
    tablas: [{ columnas, filas: data.filas, totales }],
    nombreArchivo: nombre,
  });
});

export const obtenerAbonos = asyncHandler(async (req, res) => {
  const query = reporteRangoQuerySchema.parse(req.query);
  const data = await reportesService.abonosReporte({
    desde: parseFechaDesde(query.desde),
    hasta: parseFechaHasta(query.hasta),
    clienteId: query.clienteId,
  });
  const totales = data.totales as unknown as FilaAbono;
  const nombre = `abonos_${hoyISO()}.${query.formato}`;

  if (query.formato === 'json') {
    res.json({ data });
    return;
  }

  if (query.formato === 'xlsx') {
    const columnas: ColumnaXLSX<FilaAbono>[] = [
      { titulo: 'Fecha', formato: 'fecha', valor: (f) => fechaExcel(f.fecha) },
      { titulo: 'Cliente', ancho: 26, valor: (f) => f.cliente },
      { titulo: 'Documento', ancho: 15, valor: (f) => f.documento },
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.creditoId ?? null },
      { titulo: 'Monto', formato: 'dinero', valor: (f) => aPesos(f.monto) },
      { titulo: 'Método', ancho: 16, valor: (f) => f.metodoPago },
      { titulo: 'Referencia', ancho: 20, valor: (f) => f.referencia },
      { titulo: 'Nota', ancho: 32, wrap: true, valor: (f) => f.nota },
      { titulo: 'Registrado por', ancho: 24, valor: (f) => f.registradoPor },
    ];
    const filtrosXLSX = [
      query.desde ? `Desde: ${fechaCorta(parseFechaDesde(query.desde)!)}` : null,
      query.hasta ? `Hasta: ${fechaCorta(parseFechaHasta(query.hasta)!)}` : null,
      query.clienteId ? `Cliente ID: ${query.clienteId}` : null,
    ].filter(Boolean);
    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Abonos',
          titulo: 'Reporte de abonos',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: [
            ...(filtrosXLSX.length ? [filtrosXLSX.join('   ·   ')] : []),
            lineaGenerado(data.generadoEn),
          ],
          secciones: [{ columnas, filas: data.filas, totales }],
        },
      ],
    });
    return;
  }

  if (query.formato === 'csv') {
    const columnas: ColumnaCSV<FilaAbono>[] = [
      { titulo: 'Fecha', valor: (f) => (f.fecha ? new Date(f.fecha).toISOString().slice(0, 10) : '') },
      { titulo: 'Cliente', valor: (f) => f.cliente },
      { titulo: 'Documento', valor: (f) => f.documento },
      { titulo: 'Crédito', valor: (f) => f.creditoId ?? '' },
      { titulo: 'Monto', valor: (f) => Math.round(f.monto / 100) },
      { titulo: 'Método', valor: (f) => f.metodoPago },
      { titulo: 'Referencia', valor: (f) => f.referencia },
      { titulo: 'Nota', valor: (f) => f.nota },
      { titulo: 'Registrado por', valor: (f) => f.registradoPor },
    ];
    enviarCSV(res, nombre, generarCSV(columnas, data.filas, totales));
    return;
  }

  const columnas: ColumnaPDF[] = [
    { titulo: 'Fecha', ancho: 0.9, valor: (f: FilaAbono) => fechaCorta(f.fecha) },
    { titulo: 'Cliente', ancho: 2, valor: (f: FilaAbono) => f.cliente },
    { titulo: 'Crédito', ancho: 0.6, valor: (f: FilaAbono) => (f.creditoId != null ? `#${f.creditoId}` : '') },
    { titulo: 'Monto', ancho: 1.3, alinear: 'right', valor: (f: FilaAbono) => (f.monto ? formatCOP(f.monto) : '') },
    { titulo: 'Método', ancho: 1.1, valor: (f: FilaAbono) => f.metodoPago },
    { titulo: 'Referencia', ancho: 1.3, valor: (f: FilaAbono) => f.referencia },
    { titulo: 'Registrado por', ancho: 1.5, valor: (f: FilaAbono) => f.registradoPor },
  ];
  const filtros = [
    query.desde ? `Desde: ${fechaCorta(parseFechaDesde(query.desde)!)}` : null,
    query.hasta ? `Hasta: ${fechaCorta(parseFechaHasta(query.hasta)!)}` : null,
    query.clienteId ? `Cliente ID: ${query.clienteId}` : null,
  ].filter(Boolean);

  enviarPDF(res, {
    titulo: 'Reporte de abonos',
    subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
    lineasResumen: filtros.length ? [filtros.join('   ·   ')] : undefined,
    tablas: [{ columnas, filas: data.filas, totales }],
    nombreArchivo: nombre,
  });
});

export const obtenerGananciasPerdidas = asyncHandler(async (req, res) => {
  const query = reporteGananciasQuerySchema.parse(req.query);
  const data = await reportesService.gananciasPerdidas({
    periodo: query.periodo,
    fecha: query.fecha,
    desde: query.desde,
    hasta: query.hasta,
  });
  const totales = data.totales as unknown as FilaGyP;
  const sufijo =
    data.filtro.periodo === 'todo'
      ? 'todo'
      : data.filtro.periodo === 'personalizado'
        ? `personalizado_${data.filtro.desde}_${data.filtro.hasta}`
        : `${data.filtro.periodo}_${data.filtro.fechaReferencia ?? hoyISO()}`;
  const nombre = `ganancias_perdidas_${sufijo}_${hoyISO()}.${query.formato}`;
  const esTodo = data.filtro.esTodo;
  const etiqueta = (todo: string, periodo: string): string => (esTodo ? todo : periodo);
  const resumenGyP = data.resumen;

  const rangoTexto =
    data.filtro.desde && data.filtro.hasta
      ? data.filtro.desde === data.filtro.hasta
        ? data.filtro.desde
        : `${data.filtro.desde} a ${data.filtro.hasta}`
      : '';
  const lineaPeriodo = `Período: ${data.filtro.etiqueta}${
    rangoTexto ? ` (${rangoTexto}, hora Colombia)` : ''
  }`;
  const lineas = [
    `${lineaPeriodo}   ·   Corte: ${fechaCorta(data.filtro.corte)}`,
    `${etiqueta('Capital prestado', 'Capital prestado al corte')}: ${formatCOP(resumenGyP.capitalPrestado)}   ·   ${etiqueta('Total por cobrar', 'Total por cobrar al cierre')}: ${formatCOP(resumenGyP.totalPorCobrar)}   ·   ${etiqueta('Total abonado', 'Abonado en el período')}: ${formatCOP(resumenGyP.totalAbonado)}   ·   ${etiqueta('Total abonado acumulado', 'Abonado acumulado al cierre')}: ${formatCOP(resumenGyP.abonadoAcumulado)}   ·   ${etiqueta('Cartera pendiente', 'Cartera pendiente al cierre')}: ${formatCOP(resumenGyP.carteraPendiente)}`,
    `${etiqueta('Ganancia realizada', 'Ganancia realizada del período')}: ${formatCOP(resumenGyP.gananciaRealizada)}   ·   ${etiqueta('Ganancia potencial', 'Ganancia potencial al cierre')}: ${formatCOP(resumenGyP.gananciaPotencial)}   ·   ${etiqueta('Pérdida realizada', 'Pérdida realizada del período')}: ${formatCOP(resumenGyP.perdidaRealizada)}   ·   ${etiqueta('Pérdida potencial', 'Pérdida potencial al cierre')}: ${formatCOP(resumenGyP.perdidaPotencial)}`,
    `${etiqueta('Resultado total (balance)', 'Resultado total del período (balance)')}: ${formatCOP(resumenGyP.balance)}   ·   Utilidad proyectada: ${formatCOP(resumenGyP.utilidadProyectada)}`,
  ];

  if (query.formato === 'json') {
    res.json({ data });
    return;
  }

  if (query.formato === 'xlsx') {
    const notaPeriodo = esTodo
      ? 'Ganancia realizada, pérdida realizada y abonado corresponden a todo el histórico.'
      : 'Ganancia realizada, pérdida realizada y abonado corresponden al período; cartera, ganancia potencial y pérdida potencial son saldos al cierre.';
    const filasResumenXLSX: FilaKPI[] = [
      {
        indicador: etiqueta('Capital prestado', 'Capital prestado al corte'),
        valor: resumenGyP.capitalPrestado,
        esDinero: true,
      },
      {
        indicador: etiqueta('Total por cobrar', 'Total por cobrar al cierre'),
        valor: resumenGyP.totalPorCobrar,
        esDinero: true,
      },
      {
        indicador: etiqueta('Total abonado', 'Total abonado acumulado'),
        valor: resumenGyP.totalAbonado,
        esDinero: true,
      },
      {
        indicador: etiqueta('Total abonado acumulado', 'Abonado acumulado al cierre'),
        valor: resumenGyP.abonadoAcumulado,
        esDinero: true,
      },
      {
        indicador: etiqueta('Cartera pendiente', 'Cartera pendiente al cierre'),
        valor: resumenGyP.carteraPendiente,
        esDinero: true,
      },
      {
        indicador: etiqueta('Ganancia realizada', 'Ganancia realizada del período'),
        valor: resumenGyP.gananciaRealizada,
        esDinero: true,
      },
      {
        indicador: etiqueta('Ganancia potencial', 'Ganancia potencial al cierre'),
        valor: resumenGyP.gananciaPotencial,
        esDinero: true,
      },
      {
        indicador: etiqueta('Pérdida realizada', 'Pérdida realizada del período'),
        valor: resumenGyP.perdidaRealizada,
        esDinero: true,
      },
      {
        indicador: etiqueta('Pérdida potencial', 'Pérdida potencial al cierre'),
        valor: resumenGyP.perdidaPotencial,
        esDinero: true,
      },
      {
        indicador: etiqueta(
          'Resultado total (balance)',
          'Resultado total del período (balance)',
        ),
        valor: resumenGyP.balance,
        esDinero: true,
        destacado: true,
      },
      {
        indicador: 'Utilidad proyectada',
        valor: resumenGyP.utilidadProyectada,
        esDinero: true,
        destacado: true,
      },
    ];
    const lineasContexto = [
      lineaPeriodo,
      `Corte: ${fechaCorta(data.filtro.corte)}   ·   ${lineaGenerado(data.generadoEn)}`,
      notaPeriodo,
    ];
    const columnasDetalle: ColumnaXLSX<FilaGyP>[] = [
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.creditoId ?? null },
      { titulo: 'Cliente', ancho: 26, valor: (f) => f.cliente },
      { titulo: 'Capital', formato: 'dinero', valor: (f) => aPesos(f.capital) },
      { titulo: 'Interés', formato: 'dinero', valor: (f) => aPesos(f.interes) },
      { titulo: 'Total', formato: 'dinero', valor: (f) => aPesos(f.total) },
      { titulo: 'Abonado', formato: 'dinero', valor: (f) => aPesos(f.abonado) },
      { titulo: 'Abon. acumulado', formato: 'dinero', valor: (f) => aPesos(f.abonadoAcumulado) },
      { titulo: 'Saldo', formato: 'dinero', valor: (f) => aPesos(f.saldo) },
      { titulo: 'Gan. realizada', formato: 'dinero', valor: (f) => aPesos(f.gananciaRealizada) },
      { titulo: 'Gan. pendiente', formato: 'dinero', valor: (f) => aPesos(f.gananciaPendiente) },
      { titulo: 'Pérd. realizada', formato: 'dinero', valor: (f) => aPesos(f.perdidaRealizada) },
      { titulo: 'Pérd. potencial', formato: 'dinero', valor: (f) => aPesos(f.perdidaPotencial) },
      {
        titulo: 'Estado',
        ancho: 13,
        alinear: 'center',
        valor: (f) => f.estado,
        color: (f) => colorEstado(f.estado),
      },
    ];
    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Resumen',
          titulo: 'Ganancias y pérdidas',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: lineasContexto,
          congelar: false,
          secciones: [
            {
              columnas: COLUMNAS_KPI_XLSX,
              filas: filasResumenXLSX,
              resaltar: (fila) => fila.destacado === true,
            },
          ],
        },
        {
          nombre: 'Detalle',
          titulo: 'Ganancias y pérdidas · Detalle por crédito',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: lineasContexto.slice(0, 2),
          secciones: [{ columnas: columnasDetalle, filas: data.filas, totales }],
        },
      ],
    });
    return;
  }

  if (query.formato === 'csv') {
    const columnas: ColumnaCSV<FilaGyP>[] = [
      { titulo: 'Crédito', valor: (f) => f.creditoId ?? '' },
      { titulo: 'Cliente', valor: (f) => f.cliente },
      { titulo: 'Capital', valor: (f) => Math.round(f.capital / 100) },
      { titulo: 'Interés', valor: (f) => Math.round(f.interes / 100) },
      { titulo: 'Total', valor: (f) => Math.round(f.total / 100) },
      { titulo: 'Abonado', valor: (f) => Math.round(f.abonado / 100) },
      { titulo: 'Abonado acumulado', valor: (f) => Math.round(f.abonadoAcumulado / 100) },
      { titulo: 'Saldo', valor: (f) => Math.round(f.saldo / 100) },
      { titulo: 'Ganancia realizada', valor: (f) => Math.round(f.gananciaRealizada / 100) },
      { titulo: 'Ganancia pendiente', valor: (f) => Math.round(f.gananciaPendiente / 100) },
      { titulo: 'Pérdida realizada', valor: (f) => Math.round(f.perdidaRealizada / 100) },
      { titulo: 'Pérdida potencial', valor: (f) => Math.round(f.perdidaPotencial / 100) },
      { titulo: 'Estado', valor: (f) => f.estado },
    ];
    const notas = [
      'Reporte de ganancias y pérdidas',
      lineaPeriodo,
      `Generado: ${fechaCorta(data.generadoEn)}`,
      esTodo
        ? 'Ganancia realizada, pérdida realizada y abonado corresponden a todo el histórico.'
        : 'Ganancia realizada, pérdida realizada y abonado corresponden al período; cartera, ganancia potencial y pérdida potencial son saldos al cierre.',
    ];
    enviarCSV(res, nombre, generarCSV(columnas, data.filas, totales, notas));
    return;
  }

  const columnas: ColumnaPDF[] = [
    { titulo: 'Crédito', ancho: 0.55, valor: (f: FilaGyP) => (f.creditoId != null ? `#${f.creditoId}` : '') },
    { titulo: 'Cliente', ancho: 1.7, valor: (f: FilaGyP) => f.cliente },
    { titulo: 'Capital', ancho: 1.05, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.capital) },
    { titulo: 'Interés', ancho: 0.95, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.interes) },
    { titulo: 'Total', ancho: 1.05, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.total) },
    { titulo: 'Abonado', ancho: 1.05, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.abonado) },
    { titulo: 'Abon. acum.', ancho: 1.05, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.abonadoAcumulado) },
    { titulo: 'Saldo', ancho: 1.05, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.saldo) },
    { titulo: 'Gan. realizada', ancho: 1.1, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.gananciaRealizada) },
    { titulo: 'Gan. pendiente', ancho: 1.1, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.gananciaPendiente) },
    { titulo: 'Pérd. realizada', ancho: 1.1, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.perdidaRealizada) },
    { titulo: 'Pérd. potencial', ancho: 1.1, alinear: 'right', valor: (f: FilaGyP) => formatCOP(f.perdidaPotencial) },
    { titulo: 'Estado', ancho: 0.85, valor: (f: FilaGyP) => f.estado },
  ];
  enviarPDF(res, {
    titulo: 'Reporte de ganancias y pérdidas',
    subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
    lineasResumen: lineas,
    tablas: [{ columnas, filas: data.filas, totales }],
    nombreArchivo: nombre,
  });
});

export const obtenerMorosos = asyncHandler(async (req, res) => {
  const query = reporteRangoQuerySchema.parse(req.query);
  const data = await reportesService.morosos(query.diasMinimos);
  const totales = data.totales as unknown as FilaMoroso;
  const nombre = `morosos_${hoyISO()}.${query.formato}`;

  if (query.formato === 'json') {
    res.json({ data });
    return;
  }

  if (query.formato === 'xlsx') {
    const columnas: ColumnaXLSX<FilaMoroso>[] = [
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.creditoId ?? null },
      { titulo: 'Cliente', ancho: 26, valor: (f) => f.cliente },
      { titulo: 'Documento', ancho: 15, valor: (f) => f.documento },
      { titulo: 'Teléfono', ancho: 15, valor: (f) => f.telefono },
      { titulo: 'Saldo', formato: 'dinero', valor: (f) => aPesos(f.saldo) },
      {
        titulo: 'Días de atraso',
        ancho: 14,
        formato: 'entero',
        valor: (f) => (f.creditoId != null ? f.diasAtraso : null),
      },
      {
        titulo: 'Estado',
        ancho: 13,
        alinear: 'center',
        valor: (f) => f.estado,
        color: (f) => colorEstado(f.estado),
      },
    ];
    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Morosos',
          titulo: 'Reporte de clientes morosos',
          subtitulo: `Créditos en mora con al menos ${query.diasMinimos} días de atraso · Cifras en COP`,
          lineas: [lineaGenerado(data.generadoEn)],
          secciones: [{ columnas, filas: data.filas, totales }],
        },
      ],
    });
    return;
  }

  if (query.formato === 'csv') {
    const columnas: ColumnaCSV<FilaMoroso>[] = [
      { titulo: 'Crédito', valor: (f) => f.creditoId ?? '' },
      { titulo: 'Cliente', valor: (f) => f.cliente },
      { titulo: 'Documento', valor: (f) => f.documento },
      { titulo: 'Teléfono', valor: (f) => f.telefono },
      { titulo: 'Saldo', valor: (f) => Math.round(f.saldo / 100) },
      { titulo: 'Días de atraso', valor: (f) => f.diasAtraso },
      { titulo: 'Estado', valor: (f) => f.estado },
    ];
    enviarCSV(res, nombre, generarCSV(columnas, data.filas, totales));
    return;
  }

  const columnas: ColumnaPDF[] = [
    { titulo: 'Crédito', ancho: 0.6, valor: (f: FilaMoroso) => (f.creditoId != null ? `#${f.creditoId}` : '') },
    { titulo: 'Cliente', ancho: 2.2, valor: (f: FilaMoroso) => f.cliente },
    { titulo: 'Documento', ancho: 1.2, valor: (f: FilaMoroso) => f.documento },
    { titulo: 'Teléfono', ancho: 1.2, valor: (f: FilaMoroso) => f.telefono },
    { titulo: 'Saldo', ancho: 1.4, alinear: 'right', valor: (f: FilaMoroso) => formatCOP(f.saldo) },
    { titulo: 'Días de atraso', ancho: 1, alinear: 'right', valor: (f: FilaMoroso) => (f.creditoId != null ? String(f.diasAtraso) : '') },
    { titulo: 'Estado', ancho: 1, valor: (f: FilaMoroso) => f.estado },
  ];
  enviarPDF(res, {
    titulo: 'Reporte de clientes morosos',
    subtitulo: `Créditos en mora con al menos ${query.diasMinimos} días de atraso · Cifras en COP`,
    tablas: [{ columnas, filas: data.filas, totales }],
    nombreArchivo: nombre,
  });
});

export const obtenerEstadoCuenta = asyncHandler(async (req, res) => {
  const clienteId = idSchema.parse(req.params.clienteId);
  const { formato } = estadoCuentaQuerySchema.parse(req.query);
  const data = await reportesService.estadoCuenta(clienteId);
  const nombre = `estado_cuenta_${data.cliente.documento}_${hoyISO()}.${formato}`;

  if (formato === 'json') {
    res.json({ data });
    return;
  }

  const totalesCredito = {
    id: null,
    fechaInicio: null,
    montoCapital: data.totales.capital,
    montoInteres: data.totales.intereses,
    montoTotal: data.totales.total,
    numeroCuotas: 0,
    estado: '',
    abonado: data.totales.abonado,
    saldo: data.totales.saldo,
    gananciaRealizada: data.totales.gananciaRealizada,
    gananciaPendiente: 0,
    diasAtraso: 0,
  } as unknown as FilaEstadoCuenta;

  if (formato === 'xlsx') {
    type FilaAbonoEC = DataEstadoCuenta['abonos'][number];
    const filasResumenXLSX: FilaKPI[] = [
      { indicador: 'Capital', valor: data.totales.capital, esDinero: true },
      { indicador: 'Intereses', valor: data.totales.intereses, esDinero: true },
      { indicador: 'Total', valor: data.totales.total, esDinero: true },
      { indicador: 'Abonado', valor: data.totales.abonado, esDinero: true },
      { indicador: 'Saldo', valor: data.totales.saldo, esDinero: true, destacado: true },
      { indicador: 'Ganancia realizada', valor: data.totales.gananciaRealizada, esDinero: true },
    ];
    const lineasCliente = [
      `Cliente: ${data.cliente.nombre}   ·   Documento: ${data.cliente.documento}   ·   Teléfono: ${data.cliente.telefono || '—'}`,
      data.cliente.direccion ? `Dirección: ${data.cliente.direccion}` : null,
      `Créditos: ${data.creditos.length}   ·   Abonos: ${data.abonos.length}   ·   ${lineaGenerado(data.generadoEn)}`,
    ].filter((linea): linea is string => Boolean(linea));
    const lineasSecundarias = [
      `Cliente: ${data.cliente.nombre}   ·   Documento: ${data.cliente.documento}`,
      lineaGenerado(data.generadoEn),
    ];

    const columnasCredito: ColumnaXLSX<FilaEstadoCuenta>[] = [
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.id ?? null },
      { titulo: 'Inicio', formato: 'fecha', valor: (f) => fechaExcel(f.fechaInicio) },
      { titulo: 'Capital', formato: 'dinero', valor: (f) => aPesos(f.montoCapital) },
      { titulo: 'Interés', formato: 'dinero', valor: (f) => aPesos(f.montoInteres) },
      { titulo: 'Total', formato: 'dinero', valor: (f) => aPesos(f.montoTotal) },
      { titulo: 'Abonado', formato: 'dinero', valor: (f) => aPesos(f.abonado) },
      { titulo: 'Saldo', formato: 'dinero', valor: (f) => aPesos(f.saldo) },
      { titulo: 'Gan. realizada', formato: 'dinero', valor: (f) => aPesos(f.gananciaRealizada) },
      {
        titulo: 'Estado',
        ancho: 13,
        alinear: 'center',
        valor: (f) => f.estado,
        color: (f) => colorEstado(f.estado),
      },
    ];

    const columnasAbonos: ColumnaXLSX<FilaAbonoEC>[] = [
      { titulo: 'Fecha', formato: 'fecha', valor: (f) => fechaExcel(f.fecha) },
      { titulo: 'Crédito', ancho: 10, alinear: 'center', formato: FORMATO_CREDITO, valor: (f) => f.creditoId ?? null },
      { titulo: 'Monto', formato: 'dinero', valor: (f) => aPesos(f.monto) },
      { titulo: 'Método', ancho: 16, valor: (f) => f.metodoPago },
      { titulo: 'Referencia', ancho: 20, valor: (f) => f.referencia },
      { titulo: 'Nota', ancho: 32, wrap: true, valor: (f) => f.nota },
      { titulo: 'Registrado por', ancho: 24, valor: (f) => f.registradoPor },
    ];

    const totalesAbonos = {
      id: null,
      fecha: null,
      creditoId: null,
      monto: data.abonos.reduce((suma, abono) => suma + abono.monto, 0),
      metodoPago: 'TOTAL',
      referencia: '',
      nota: '',
      registradoPor: '',
    } as unknown as FilaAbonoEC;

    await enviarXLSX(res, {
      nombreArchivo: nombre,
      hojas: [
        {
          nombre: 'Resumen',
          titulo: 'Estado de cuenta',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: lineasCliente,
          congelar: false,
          secciones: [
            {
              columnas: COLUMNAS_KPI_XLSX,
              filas: filasResumenXLSX,
              resaltar: (fila) => fila.destacado === true,
            },
          ],
        },
        {
          nombre: 'Créditos',
          titulo: 'Créditos del cliente',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: lineasSecundarias,
          secciones: [{ columnas: columnasCredito, filas: data.creditos, totales: totalesCredito }],
        },
        {
          nombre: 'Historial abonos',
          titulo: 'Historial de abonos',
          subtitulo: 'Sistema de Abonos · Cifras en pesos colombianos (COP)',
          lineas: lineasSecundarias,
          secciones: [{ columnas: columnasAbonos, filas: data.abonos, totales: totalesAbonos }],
        },
      ],
    });
    return;
  }

  if (formato === 'csv') {
    const columnas: ColumnaCSV<FilaEstadoCuenta>[] = [
      { titulo: 'Cliente', valor: () => data.cliente.nombre },
      { titulo: 'Documento', valor: () => data.cliente.documento },
      { titulo: 'Crédito', valor: (f) => f.id ?? '' },
      { titulo: 'Fecha inicio', valor: (f) => (f.fechaInicio ? new Date(f.fechaInicio).toISOString().slice(0, 10) : '') },
      { titulo: 'Capital', valor: (f) => Math.round(f.montoCapital / 100) },
      { titulo: 'Interés', valor: (f) => Math.round(f.montoInteres / 100) },
      { titulo: 'Total', valor: (f) => Math.round(f.montoTotal / 100) },
      { titulo: 'Abonado', valor: (f) => Math.round(f.abonado / 100) },
      { titulo: 'Saldo', valor: (f) => Math.round(f.saldo / 100) },
      { titulo: 'Ganancia realizada', valor: (f) => Math.round(f.gananciaRealizada / 100) },
      { titulo: 'Estado', valor: (f) => f.estado },
    ];
    enviarCSV(res, nombre, generarCSV(columnas, data.creditos, totalesCredito));
    return;
  }

  const lineasResumen = [
    `Cliente: ${data.cliente.nombre}   ·   Documento: ${data.cliente.documento}   ·   Teléfono: ${data.cliente.telefono || '—'}`,
    data.cliente.direccion ? `Dirección: ${data.cliente.direccion}` : '',
    `Capital: ${formatCOP(data.totales.capital)}   ·   Intereses: ${formatCOP(data.totales.intereses)}   ·   Total: ${formatCOP(data.totales.total)}   ·   Abonado: ${formatCOP(data.totales.abonado)}   ·   Saldo: ${formatCOP(data.totales.saldo)}   ·   Ganancia realizada: ${formatCOP(data.totales.gananciaRealizada)}`,
  ].filter(Boolean);

  const columnasCredito: ColumnaPDF[] = [
    { titulo: 'Crédito', ancho: 0.6, valor: (f: FilaEstadoCuenta) => (f.id != null ? `#${f.id}` : '') },
    { titulo: 'Inicio', ancho: 0.9, valor: (f: FilaEstadoCuenta) => fechaCorta(f.fechaInicio) },
    { titulo: 'Capital', ancho: 1.2, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.montoCapital) },
    { titulo: 'Interés', ancho: 1.1, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.montoInteres) },
    { titulo: 'Total', ancho: 1.2, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.montoTotal) },
    { titulo: 'Abonado', ancho: 1.2, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.abonado) },
    { titulo: 'Saldo', ancho: 1.2, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.saldo) },
    { titulo: 'Gan. realizada', ancho: 1.1, alinear: 'right', valor: (f: FilaEstadoCuenta) => formatCOP(f.gananciaRealizada) },
    { titulo: 'Estado', ancho: 1, valor: (f: FilaEstadoCuenta) => f.estado },
  ];

  const columnasAbonos: ColumnaPDF[] = [
    { titulo: 'Fecha', ancho: 0.9, valor: (f: DataEstadoCuenta['abonos'][number]) => fechaCorta(f.fecha) },
    { titulo: 'Crédito', ancho: 0.6, valor: (f: DataEstadoCuenta['abonos'][number]) => `#${f.creditoId}` },
    { titulo: 'Monto', ancho: 1.3, alinear: 'right', valor: (f: DataEstadoCuenta['abonos'][number]) => formatCOP(f.monto) },
    { titulo: 'Método', ancho: 1, valor: (f: DataEstadoCuenta['abonos'][number]) => f.metodoPago },
    { titulo: 'Referencia', ancho: 1.4, valor: (f: DataEstadoCuenta['abonos'][number]) => f.referencia },
    { titulo: 'Nota', ancho: 2, valor: (f: DataEstadoCuenta['abonos'][number]) => f.nota },
    { titulo: 'Registrado por', ancho: 1.5, valor: (f: DataEstadoCuenta['abonos'][number]) => f.registradoPor },
  ];

  enviarPDF(res, {
    titulo: 'Estado de cuenta',
    lineasResumen,
    tablas: [
      { titulo: 'Créditos', columnas: columnasCredito, filas: data.creditos, totales: totalesCredito },
      { titulo: 'Historial de abonos', columnas: columnasAbonos, filas: data.abonos },
    ],
    nombreArchivo: nombre,
  });
});

export const obtenerLineaTiempo = asyncHandler(async (_req, res) => {
  const data = await reportesService.lineaTiempo();
  res.json({ data });
});
