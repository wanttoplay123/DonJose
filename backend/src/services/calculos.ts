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

/** Suma meses a una fecha (UTC). */
export function sumarMeses(fecha: Date, meses: number): Date {
  const resultado = new Date(fecha.getTime());
  resultado.setUTCMonth(resultado.getUTCMonth() + meses);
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
