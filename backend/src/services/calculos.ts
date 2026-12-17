import type { EstadoCredito, EstadoCuota } from '@prisma/client';
import { roundToPeso } from '../utils/money';

export interface CuotaBase {
  monto: number;
  fechaVencimiento: Date;
}

/** Calcula el interés en centavos. Prioriza un monto manual; si no, porcentaje sobre el capital. */
export function calcularMontoInteres(
  montoCapital: number,
  interesPorcentaje?: number | null,
  montoInteres?: number | null,
): number {
  if (montoInteres != null) return Math.max(0, Math.round(montoInteres));
  if (interesPorcentaje != null && interesPorcentaje > 0) {
    return roundToPeso(Math.round((montoCapital * interesPorcentaje) / 100));
  }
  return 0;
}

/** Suma meses a una fecha (UTC) sin desbordar al mes siguiente (31 ene + 1 mes = 28/29 feb). */
export function sumarMeses(fecha: Date, meses: number): Date {
  const resultado = new Date(fecha.getTime());
  const diaOriginal = resultado.getUTCDate();
  resultado.setUTCDate(1);
  resultado.setUTCMonth(resultado.getUTCMonth() + meses);
  const ultimoDiaDelMes = new Date(
    Date.UTC(resultado.getUTCFullYear(), resultado.getUTCMonth() + 1, 0),
  ).getUTCDate();
  resultado.setUTCDate(Math.min(diaOriginal, ultimoDiaDelMes));
  return resultado;
}

/**
 * Estados de las cuotas asumiendo que los abonos cubren primero las cuotas más antiguas.
 */
export function calcularEstadosCuotas(
  cuotasOrdenadas: CuotaBase[],
  totalAbonado: number,
  ahora: Date,
): EstadoCuota[] {
  let acumulado = 0;
  return cuotasOrdenadas.map((cuota) => {
    acumulado += cuota.monto;
    if (totalAbonado >= acumulado) return 'PAGADA';
    return cuota.fechaVencimiento.getTime() < ahora.getTime() ? 'VENCIDA' : 'PENDIENTE';
  });
}

export function calcularEstadoCredito(params: {
  montoTotal: number;
  totalAbonado: number;
  cuotas: CuotaBase[];
  ahora: Date;
}): EstadoCredito {
  const { montoTotal, totalAbonado, cuotas, ahora } = params;
  const saldo = montoTotal - totalAbonado;
  if (saldo <= 0) return 'PAGADO';
  const estados = calcularEstadosCuotas(cuotas, totalAbonado, ahora);
  if (estados.includes('VENCIDA')) return 'EN_MORA';
  return totalAbonado > 0 ? 'PARCIAL' : 'PENDIENTE';
}

/** Días de atraso de la cuota vencida impaga más antigua. */
export function diasDeAtraso(
  cuotasOrdenadas: CuotaBase[],
  totalAbonado: number,
  ahora: Date,
): number {
  let acumulado = 0;
  for (const cuota of cuotasOrdenadas) {
    acumulado += cuota.monto;
    if (totalAbonado < acumulado && cuota.fechaVencimiento.getTime() < ahora.getTime()) {
      return Math.floor((ahora.getTime() - cuota.fechaVencimiento.getTime()) / 86_400_000);
    }
  }
  return 0;
}

export interface ResumenCredito {
  abonado: number;
  saldo: number;
  porcentajeCobrado: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  capitalNoRecuperado: number;
  perdidaRealizada: number;
  perdidaPotencial: number;
  diasAtraso: number;
  estadoEfectivo: EstadoCredito;
}

export function calcularResumenCredito(
  credito: {
    montoCapital: number;
    montoInteres: number;
    montoTotal: number;
    estado: EstadoCredito;
  },
  abonado: number,
  cuotasOrdenadas: CuotaBase[],
  ahora: Date,
): ResumenCredito {
  const total = credito.montoTotal;
  const abonadoCubierto = Math.max(0, Math.min(abonado, total));
  const saldo = Math.max(0, total - abonado);
  const porcentajeCobrado = total > 0 ? abonadoCubierto / total : 0;

  const gananciaRealizada = Math.min(
    credito.montoInteres,
    Math.round(credito.montoInteres * porcentajeCobrado),
  );
  const gananciaPendiente = Math.max(0, credito.montoInteres - gananciaRealizada);
  const capitalNoRecuperado = total > 0 ? Math.round(credito.montoCapital * (saldo / total)) : 0;
  const dias = diasDeAtraso(cuotasOrdenadas, abonado, ahora);

  if (credito.estado === 'CASTIGADO') {
    return {
      abonado: abonadoCubierto,
      saldo,
      porcentajeCobrado,
      gananciaRealizada,
      gananciaPendiente: 0,
      capitalNoRecuperado,
      perdidaRealizada: capitalNoRecuperado,
      perdidaPotencial: 0,
      diasAtraso: dias,
      estadoEfectivo: 'CASTIGADO',
    };
  }

  const estadoEfectivo: EstadoCredito =
    credito.estado === 'PAGADO' || saldo <= 0
      ? 'PAGADO'
      : calcularEstadoCredito({
          montoTotal: total,
          totalAbonado: abonado,
          cuotas: cuotasOrdenadas,
          ahora,
        });

  const perdidaPotencial = estadoEfectivo === 'EN_MORA' && dias > 90 ? saldo : 0;

  return {
    abonado: abonadoCubierto,
    saldo,
    porcentajeCobrado,
    gananciaRealizada,
    gananciaPendiente,
    capitalNoRecuperado,
    perdidaRealizada: 0,
    perdidaPotencial,
    diasAtraso: dias,
    estadoEfectivo,
  };
}

export interface CreditoPeriodoBase {
  montoCapital: number;
  montoInteres: number;
  montoTotal: number;
  estado: EstadoCredito;
  fechaCastigo: Date | null;
  cuotas: CuotaBase[];
  abonos: { monto: number; fecha: Date }[];
}

export interface RangoCalculoPeriodo {
  /** Inicio inclusivo del período; null = todo el histórico. */
  desde: Date | null;
  /** Instante de corte: solo se consideran abonos y vencimientos hasta aquí. */
  corte: Date;
}

export interface ResumenCreditoPeriodo extends ResumenCredito {
  abonadoAcumulado: number;
}

function interesReconocido(montoInteres: number, abonadoCubierto: number, total: number): number {
  if (total <= 0) return 0;
  const porcentaje = Math.max(0, Math.min(1, abonadoCubierto / total));
  return Math.min(montoInteres, Math.round(montoInteres * porcentaje));
}

/**
 * Calcula un crédito para un período:
 * - abonado / gananciaRealizada / pérdidaRealizada = movimiento del período.
 * - abonadoAcumulado / saldo / gananciaPendiente / pérdidaPotencial = saldos al corte.
 * - La ganancia del período es el interés reconocido entre el acumulado al corte y el previo al inicio.
 */
export function calcularResumenCreditoPeriodo(
  credito: CreditoPeriodoBase,
  rango: RangoCalculoPeriodo,
): ResumenCreditoPeriodo {
  const { desde, corte } = rango;
  const total = credito.montoTotal;
  const msCorte = corte.getTime();
  const msDesde = desde?.getTime() ?? null;

  let abonadoAcumuladoBruto = 0;
  let abonadoPrevioBruto = 0;
  for (const abono of credito.abonos) {
    const msAbono = abono.fecha.getTime();
    if (msAbono <= msCorte) {
      abonadoAcumuladoBruto += abono.monto;
      if (msDesde != null && msAbono < msDesde) abonadoPrevioBruto += abono.monto;
    }
  }

  const abonadoAcumulado = Math.max(0, Math.min(abonadoAcumuladoBruto, total));
  const abonadoPrevio = Math.max(0, Math.min(abonadoPrevioBruto, total));
  const abonadoPeriodo = Math.max(0, abonadoAcumulado - abonadoPrevio);
  const saldo = Math.max(0, total - abonadoAcumulado);
  const porcentajeCobrado = total > 0 ? abonadoAcumulado / total : 0;

  const gananciaAcumulada = interesReconocido(credito.montoInteres, abonadoAcumulado, total);
  const gananciaPrevia = interesReconocido(credito.montoInteres, abonadoPrevio, total);
  const gananciaRealizada = Math.max(0, gananciaAcumulada - gananciaPrevia);
  const capitalNoRecuperado = total > 0 ? Math.round(credito.montoCapital * (saldo / total)) : 0;
  const dias = diasDeAtraso(credito.cuotas, abonadoAcumulado, corte);

  const castigadoAlCorte =
    credito.estado === 'CASTIGADO' &&
    (credito.fechaCastigo ? credito.fechaCastigo.getTime() <= msCorte : true);

  if (castigadoAlCorte) {
    const castigoEnPeriodo =
      msDesde == null ||
      (credito.fechaCastigo != null && credito.fechaCastigo.getTime() >= msDesde);
    return {
      abonado: abonadoPeriodo,
      abonadoAcumulado,
      saldo,
      porcentajeCobrado,
      gananciaRealizada,
      gananciaPendiente: 0,
      capitalNoRecuperado,
      perdidaRealizada: castigoEnPeriodo ? capitalNoRecuperado : 0,
      perdidaPotencial: 0,
      diasAtraso: dias,
      estadoEfectivo: 'CASTIGADO',
    };
  }

  // Si el castigo ocurrió después del corte, el crédito se evalúa como activo a esa fecha.
  const estadoEfectivo: EstadoCredito =
    saldo <= 0
      ? 'PAGADO'
      : calcularEstadoCredito({
          montoTotal: total,
          totalAbonado: abonadoAcumulado,
          cuotas: credito.cuotas,
          ahora: corte,
        });

  const gananciaPendiente = Math.max(0, credito.montoInteres - gananciaAcumulada);
  const perdidaPotencial = estadoEfectivo === 'EN_MORA' && dias > 90 ? saldo : 0;

  return {
    abonado: abonadoPeriodo,
    abonadoAcumulado,
    saldo,
    porcentajeCobrado,
    gananciaRealizada,
    gananciaPendiente,
    capitalNoRecuperado,
    perdidaRealizada: 0,
    perdidaPotencial,
    diasAtraso: dias,
    estadoEfectivo,
  };
}
