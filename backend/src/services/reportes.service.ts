import { Prisma, type EstadoCredito } from '@prisma/client';
import { prisma } from '../config/prisma';
import { NotFoundError } from '../utils/errors';
import { resolverPeriodo, type EntradaPeriodo } from '../utils/periodos';
import {
  calcularEstadosCuotas,
  calcularResumenCredito,
  calcularResumenCreditoPeriodo,
} from './calculos';

const incluirCredito = {
  cliente: true,
  cuotas: { orderBy: { numero: 'asc' } },
  abonos: { orderBy: { fecha: 'desc' } },
} satisfies Prisma.CreditoInclude;

type CreditoCompleto = Prisma.CreditoGetPayload<{ include: typeof incluirCredito }>;

export interface CreditoResumen {
  id: number;
  clienteId: number;
  clienteNombre: string;
  documento: string;
  telefono: string | null;
  montoCapital: number;
  montoInteres: number;
  montoTotal: number;
  abonado: number;
  saldo: number;
  porcentajeCobrado: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  perdidaRealizada: number;
  perdidaPotencial: number;
  diasAtraso: number;
  estado: EstadoCredito;
  fechaInicio: Date;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const formatoMesBogota = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
});

function claveMesBogota(fecha: Date): string {
  const partes = formatoMesBogota.formatToParts(fecha);
  const anio = partes.find((parte) => parte.type === 'year')?.value ?? '1970';
  const mes = partes.find((parte) => parte.type === 'month')?.value ?? '01';
  return `${anio}-${mes}`;
}

function mapearCredito(credito: CreditoCompleto, ahora: Date): CreditoResumen {
  const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
  const cuotas = credito.cuotas.map((cuota) => ({
    monto: cuota.monto,
    fechaVencimiento: cuota.fechaVencimiento,
  }));
  const resumen = calcularResumenCredito(credito, abonado, cuotas, ahora);
  return {
    id: credito.id,
    clienteId: credito.clienteId,
    clienteNombre: credito.cliente.nombre,
    documento: credito.cliente.documento,
    telefono: credito.cliente.telefono,
    montoCapital: credito.montoCapital,
    montoInteres: credito.montoInteres,
    montoTotal: credito.montoTotal,
    abonado: resumen.abonado,
    saldo: resumen.saldo,
    porcentajeCobrado: resumen.porcentajeCobrado,
    gananciaRealizada: resumen.gananciaRealizada,
    gananciaPendiente: resumen.gananciaPendiente,
    perdidaRealizada: resumen.perdidaRealizada,
    perdidaPotencial: resumen.perdidaPotencial,
    diasAtraso: resumen.diasAtraso,
    estado: resumen.estadoEfectivo,
    fechaInicio: credito.fechaInicio,
  };
}

async function obtenerCreditosResumen(ahora: Date, clienteId?: number): Promise<CreditoResumen[]> {
  const creditos = await prisma.credito.findMany({
    where: clienteId ? { clienteId } : undefined,
    include: incluirCredito,
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });
  return creditos.map((credito) => mapearCredito(credito, ahora));
}

function calcularTotales(creditos: CreditoResumen[]) {
  const totales = creditos.reduce(
    (acc, c) => {
      acc.capitalPrestado += c.montoCapital;
      acc.totalPorCobrar += c.montoTotal;
      acc.totalAbonado += c.abonado;
      acc.carteraPendiente += c.saldo;
      acc.gananciaRealizada += c.gananciaRealizada;
      acc.gananciaPendiente += c.gananciaPendiente;
      acc.perdidaRealizada += c.perdidaRealizada;
      acc.perdidaPotencial += c.perdidaPotencial;
      return acc;
    },
    {
      capitalPrestado: 0,
      totalPorCobrar: 0,
      totalAbonado: 0,
      carteraPendiente: 0,
      gananciaRealizada: 0,
      gananciaPendiente: 0,
      perdidaRealizada: 0,
      perdidaPotencial: 0,
    },
  );

  return {
    ...totales,
    balance: totales.gananciaRealizada - totales.perdidaRealizada,
    utilidadProyectada:
      totales.gananciaRealizada + totales.gananciaPendiente - totales.perdidaPotencial,
  };
}

export async function resumen(ahora = new Date()) {
  const [creditos, abonos] = await Promise.all([
    obtenerCreditosResumen(ahora),
    prisma.abono.findMany({ select: { fecha: true, monto: true } }),
  ]);

  const totales = calcularTotales(creditos);

  const creditosActivos = creditos.filter(
    (c) => c.estado !== 'PAGADO' && c.estado !== 'CASTIGADO',
  ).length;
  const clientesEnMora = new Set(
    creditos.filter((c) => c.estado === 'EN_MORA').map((c) => c.clienteId),
  ).size;

  const mesActualBogota = claveMesBogota(ahora);
  const [anioActual, mesActual] = mesActualBogota.split('-').map(Number);
  const abonosDelMes = abonos
    .filter((a) => claveMesBogota(a.fecha) === mesActualBogota)
    .reduce((suma, a) => suma + a.monto, 0);

  const abonosPorMes: {
    mes: string;
    etiqueta: string;
    etiquetaLarga: string;
    total: number;
    cantidad: number;
    ultimoAbono: string | null;
  }[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const inicio = new Date(Date.UTC(anioActual, mesActual - 1 - i, 1));
    const mes = `${inicio.getUTCFullYear()}-${String(inicio.getUTCMonth() + 1).padStart(2, '0')}`;
    const delMes = abonos.filter((a) => claveMesBogota(a.fecha) === mes);
    const total = delMes.reduce((suma, a) => suma + a.monto, 0);
    const ultimoAbono = delMes.reduce<Date | null>(
      (ultimo, abono) => (!ultimo || abono.fecha > ultimo ? abono.fecha : ultimo),
      null,
    );
    abonosPorMes.push({
      mes,
      etiqueta: `${MESES[inicio.getUTCMonth()]} ${inicio.getUTCFullYear()}`,
      etiquetaLarga: `${MESES_LARGOS[inicio.getUTCMonth()]} ${inicio.getUTCFullYear()}`,
      total,
      cantidad: delMes.length,
      ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
    });
  }

  const estados: EstadoCredito[] = ['PENDIENTE', 'PARCIAL', 'EN_MORA', 'PAGADO', 'CASTIGADO'];
  const carteraPorEstado = estados.map((estado) => {
    const filtrados = creditos.filter((c) => c.estado === estado);
    return {
      estado,
      cantidad: filtrados.length,
      saldo: filtrados.reduce((suma, c) => suma + c.saldo, 0),
    };
  });

  return {
    generadoEn: ahora.toISOString(),
    capitalPrestado: totales.capitalPrestado,
    totalPorCobrar: totales.totalPorCobrar,
    totalAbonado: totales.totalAbonado,
    carteraPendiente: totales.carteraPendiente,
    gananciaRealizada: totales.gananciaRealizada,
    gananciaPotencial: totales.gananciaPendiente,
    perdidaRealizada: totales.perdidaRealizada,
    perdidaPotencial: totales.perdidaPotencial,
    balance: totales.balance,
    utilidadProyectada: totales.utilidadProyectada,
    creditosActivos,
    clientesEnMora,
    abonosDelMes,
    abonosPorMes,
    carteraPorEstado,
  };
}

export async function cartera(ahora = new Date()) {
  const creditos = await obtenerCreditosResumen(ahora);
  const totales = calcularTotales(creditos);
  return {
    generadoEn: ahora.toISOString(),
    filas: creditos.map((c) => ({
      creditoId: c.id,
      cliente: c.clienteNombre,
      documento: c.documento,
      capital: c.montoCapital,
      interes: c.montoInteres,
      total: c.montoTotal,
      abonado: c.abonado,
      saldo: c.saldo,
      estado: c.estado,
      diasAtraso: c.diasAtraso,
    })),
    totales: {
      creditoId: null,
      cliente: 'TOTAL',
      documento: '',
      capital: totales.capitalPrestado,
      interes: creditos.reduce((s, c) => s + c.montoInteres, 0),
      total: totales.totalPorCobrar,
      abonado: totales.totalAbonado,
      saldo: totales.carteraPendiente,
      estado: '',
      diasAtraso: 0,
    },
  };
}

export interface FiltroAbonos {
  desde?: Date;
  hasta?: Date;
  clienteId?: number;
}

export async function abonosReporte({ desde, hasta, clienteId }: FiltroAbonos) {
  const abonos = await prisma.abono.findMany({
    where: {
      ...(desde || hasta
        ? { fecha: { ...(desde ? { gte: desde } : {}), ...(hasta ? { lte: hasta } : {}) } }
        : {}),
      ...(clienteId ? { credito: { clienteId } } : {}),
    },
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
    include: {
      credito: { include: { cliente: { select: { nombre: true, documento: true } } } },
      registradoPor: { select: { nombre: true } },
    },
  });

  const filas = abonos.map((abono) => ({
    id: abono.id,
    fecha: abono.fecha,
    cliente: abono.credito.cliente.nombre,
    documento: abono.credito.cliente.documento,
    creditoId: abono.creditoId,
    monto: abono.monto,
    metodoPago: abono.metodoPago,
    referencia: abono.referencia ?? '',
    nota: abono.nota ?? '',
    registradoPor: abono.registradoPor.nombre,
  }));

  return {
    generadoEn: new Date().toISOString(),
    filas,
    totales: {
      id: null,
      fecha: null,
      cliente: 'TOTAL',
      documento: '',
      creditoId: null,
      monto: filas.reduce((suma, fila) => suma + fila.monto, 0),
      metodoPago: '',
      referencia: '',
      nota: '',
      registradoPor: '',
    },
  };
}

export async function gananciasPerdidas(
  filtro: EntradaPeriodo = { periodo: 'todo' },
  ahora = new Date(),
) {
  const rango = resolverPeriodo(filtro, ahora);
  const esTodo = rango.periodo === 'todo';

  const creditos = await prisma.credito.findMany({
    where: esTodo ? undefined : { fechaInicio: { lte: rango.corte } },
    include: incluirCredito,
    orderBy: { creadoEn: 'desc' },
  });

  const filas = creditos.map((credito) => {
    const resumen = calcularResumenCreditoPeriodo(
      {
        montoCapital: credito.montoCapital,
        montoInteres: credito.montoInteres,
        montoTotal: credito.montoTotal,
        estado: credito.estado,
        fechaCastigo: credito.fechaCastigo,
        cuotas: credito.cuotas.map((cuota) => ({
          monto: cuota.monto,
          fechaVencimiento: cuota.fechaVencimiento,
        })),
        abonos: credito.abonos.map((abono) => ({ monto: abono.monto, fecha: abono.fecha })),
      },
      { desde: rango.desde, corte: rango.corte },
    );

    return {
      creditoId: credito.id,
      cliente: credito.cliente.nombre,
      capital: credito.montoCapital,
      interes: credito.montoInteres,
      total: credito.montoTotal,
      abonado: resumen.abonado,
      abonadoAcumulado: resumen.abonadoAcumulado,
      saldo: resumen.saldo,
      gananciaRealizada: resumen.gananciaRealizada,
      gananciaPendiente: resumen.gananciaPendiente,
      perdidaRealizada: resumen.perdidaRealizada,
      perdidaPotencial: resumen.perdidaPotencial,
      estado: resumen.estadoEfectivo,
    };
  });

  const suma = filas.reduce(
    (acc, fila) => {
      acc.capital += fila.capital;
      acc.interes += fila.interes;
      acc.total += fila.total;
      acc.abonado += fila.abonado;
      acc.abonadoAcumulado += fila.abonadoAcumulado;
      acc.saldo += fila.saldo;
      acc.gananciaRealizada += fila.gananciaRealizada;
      acc.gananciaPendiente += fila.gananciaPendiente;
      acc.perdidaRealizada += fila.perdidaRealizada;
      acc.perdidaPotencial += fila.perdidaPotencial;
      return acc;
    },
    {
      capital: 0,
      interes: 0,
      total: 0,
      abonado: 0,
      abonadoAcumulado: 0,
      saldo: 0,
      gananciaRealizada: 0,
      gananciaPendiente: 0,
      perdidaRealizada: 0,
      perdidaPotencial: 0,
    },
  );

  return {
    generadoEn: ahora.toISOString(),
    filtro: {
      periodo: rango.periodo,
      etiqueta: rango.etiqueta,
      fechaReferencia: rango.fechaReferencia,
      desde: rango.desdeFecha,
      hasta: rango.hastaFecha,
      corte: rango.corte.toISOString(),
      esTodo,
    },
    resumen: {
      capitalPrestado: suma.capital,
      totalPorCobrar: suma.total,
      totalAbonado: suma.abonado,
      abonadoAcumulado: suma.abonadoAcumulado,
      carteraPendiente: suma.saldo,
      gananciaRealizada: suma.gananciaRealizada,
      gananciaPotencial: suma.gananciaPendiente,
      perdidaRealizada: suma.perdidaRealizada,
      perdidaPotencial: suma.perdidaPotencial,
      balance: suma.gananciaRealizada - suma.perdidaRealizada,
      utilidadProyectada:
        suma.gananciaRealizada + suma.gananciaPendiente - suma.perdidaPotencial,
    },
    filas,
    totales: {
      creditoId: null,
      cliente: 'TOTAL',
      capital: suma.capital,
      interes: suma.interes,
      total: suma.total,
      abonado: suma.abonado,
      abonadoAcumulado: suma.abonadoAcumulado,
      saldo: suma.saldo,
      gananciaRealizada: suma.gananciaRealizada,
      gananciaPendiente: suma.gananciaPendiente,
      perdidaRealizada: suma.perdidaRealizada,
      perdidaPotencial: suma.perdidaPotencial,
      estado: '',
    },
  };
}

export async function morosos(diasMinimos: number, ahora = new Date()) {
  const creditos = await obtenerCreditosResumen(ahora);
  const filas = creditos
    .filter((c) => c.estado === 'EN_MORA' && c.diasAtraso >= diasMinimos)
    .map((c) => ({
      creditoId: c.id,
      cliente: c.clienteNombre,
      documento: c.documento,
      telefono: c.telefono ?? '',
      saldo: c.saldo,
      diasAtraso: c.diasAtraso,
      estado: c.estado,
    }));

  return {
    generadoEn: ahora.toISOString(),
    filas,
    totales: {
      creditoId: null,
      cliente: 'TOTAL',
      documento: '',
      telefono: '',
      saldo: filas.reduce((suma, fila) => suma + fila.saldo, 0),
      diasAtraso: 0,
      estado: '',
    },
  };
}

export async function estadoCuenta(clienteId: number, ahora = new Date()) {
  const cliente = await prisma.cliente.findUnique({
    where: { id: clienteId },
    include: {
      creditos: {
        orderBy: { creadoEn: 'desc' },
        include: {
          cuotas: { orderBy: { numero: 'asc' } },
          abonos: {
            orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
            include: { registradoPor: { select: { nombre: true } } },
          },
        },
      },
    },
  });
  if (!cliente) throw new NotFoundError('Cliente no encontrado.');

  const creditos = cliente.creditos.map((credito) => {
    const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
    const resumen = calcularResumenCredito(
      credito,
      abonado,
      credito.cuotas.map((cuota) => ({ monto: cuota.monto, fechaVencimiento: cuota.fechaVencimiento })),
      ahora,
    );
    return {
      id: credito.id,
      fechaInicio: credito.fechaInicio,
      montoCapital: credito.montoCapital,
      montoInteres: credito.montoInteres,
      montoTotal: credito.montoTotal,
      numeroCuotas: credito.numeroCuotas,
      estado: resumen.estadoEfectivo,
      abonado: resumen.abonado,
      saldo: resumen.saldo,
      gananciaRealizada: resumen.gananciaRealizada,
      gananciaPendiente: resumen.gananciaPendiente,
      diasAtraso: resumen.diasAtraso,
    };
  });

  const abonos = cliente.creditos.flatMap((credito) =>
    credito.abonos.map((abono) => ({
      id: abono.id,
      fecha: abono.fecha,
      creditoId: credito.id,
      monto: abono.monto,
      metodoPago: abono.metodoPago,
      referencia: abono.referencia ?? '',
      nota: abono.nota ?? '',
      registradoPor: abono.registradoPor.nombre,
    })),
  );
  abonos.sort((a, b) => b.fecha.getTime() - a.fecha.getTime());

  return {
    generadoEn: ahora.toISOString(),
    cliente: {
      id: cliente.id,
      nombre: cliente.nombre,
      documento: cliente.documento,
      telefono: cliente.telefono ?? '',
      direccion: cliente.direccion ?? '',
      notas: cliente.notas ?? '',
    },
    creditos,
    abonos,
    totales: {
      capital: creditos.reduce((s, c) => s + c.montoCapital, 0),
      intereses: creditos.reduce((s, c) => s + c.montoInteres, 0),
      total: creditos.reduce((s, c) => s + c.montoTotal, 0),
      abonado: creditos.reduce((s, c) => s + c.abonado, 0),
      saldo: creditos.reduce((s, c) => s + c.saldo, 0),
      gananciaRealizada: creditos.reduce((s, c) => s + c.gananciaRealizada, 0),
    },
  };
}

export async function lineaTiempo(ahora = new Date()) {
  const creditos = await prisma.credito.findMany({
    include: {
      cliente: true,
      cuotas: { orderBy: { numero: 'asc' } },
      abonos: { orderBy: [{ fecha: 'asc' }, { id: 'asc' }] },
    },
    orderBy: [{ fechaInicio: 'asc' }, { id: 'asc' }],
  });

  const items = creditos.map((credito) => {
    const abonadoTotal = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
    const cuotasBase = credito.cuotas.map((cuota) => ({
      monto: cuota.monto,
      fechaVencimiento: cuota.fechaVencimiento,
    }));
    const resumenCredito = calcularResumenCredito(credito, abonadoTotal, cuotasBase, ahora);
    const estadosCuotas = calcularEstadosCuotas(cuotasBase, abonadoTotal, ahora);

    const ultimaCuota = credito.cuotas[credito.cuotas.length - 1];
    const ultimoAbono = credito.abonos[credito.abonos.length - 1];
    const fechaFinEstimada = ultimaCuota ? ultimaCuota.fechaVencimiento : credito.fechaInicio;
    const fechaPagoFinal =
      resumenCredito.estadoEfectivo === 'PAGADO' && ultimoAbono ? ultimoAbono.fecha : null;
    const fechaCastigo =
      resumenCredito.estadoEfectivo === 'CASTIGADO' && credito.fechaCastigo
        ? credito.fechaCastigo
        : null;

    return {
      creditoId: credito.id,
      clienteId: credito.clienteId,
      clienteNombre: credito.cliente.nombre,
      documento: credito.cliente.documento,
      telefono: credito.cliente.telefono ?? '',
      montoCapital: credito.montoCapital,
      montoInteres: credito.montoInteres,
      montoTotal: credito.montoTotal,
      abonado: resumenCredito.abonado,
      saldo: resumenCredito.saldo,
      porcentajeCobrado: resumenCredito.porcentajeCobrado,
      diasAtraso: resumenCredito.diasAtraso,
      estado: resumenCredito.estadoEfectivo,
      fechaInicio: credito.fechaInicio.toISOString(),
      fechaFinEstimada: fechaFinEstimada.toISOString(),
      fechaPagoFinal: fechaPagoFinal ? fechaPagoFinal.toISOString() : null,
      fechaCastigo: fechaCastigo ? fechaCastigo.toISOString() : null,
      cuotas: credito.cuotas.map((cuota, idx) => ({
        id: cuota.id,
        numero: cuota.numero,
        monto: cuota.monto,
        fechaVencimiento: cuota.fechaVencimiento.toISOString(),
        estado: estadosCuotas[idx],
      })),
      abonos: credito.abonos.map((abono) => ({
        id: abono.id,
        monto: abono.monto,
        fecha: abono.fecha.toISOString(),
        metodoPago: abono.metodoPago,
        referencia: abono.referencia ?? '',
        nota: abono.nota ?? '',
      })),
    };
  });

  return {
    generadoEn: ahora.toISOString(),
    items,
  };
}
