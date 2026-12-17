import { describe, expect, it } from 'vitest';
import {
  calcularEstadosCuotas,
  calcularEstadoCredito,
  calcularMontoInteres,
  calcularResumenCredito,
  diasDeAtraso,
} from '../src/services/calculos';

const AHORA = new Date('2026-12-17T12:00:00.000Z');

describe('cálculos de crédito', () => {
  it('calcula el interés por porcentaje sobre el capital', () => {
    expect(calcularMontoInteres(100_000_000, 20)).toBe(20_000_000);
    expect(calcularMontoInteres(50_000_000, 15)).toBe(7_500_000);
  });

  it('prioriza el monto de interés manual y acepta cero', () => {
    expect(calcularMontoInteres(100_000_000, 20, 12_345_600)).toBe(12_345_600);
    expect(calcularMontoInteres(100_000_000, 0)).toBe(0);
  });

  it('marca cuotas pagadas en orden y vencidas por fecha', () => {
    const cuotas = [
      { monto: 30_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2026-12-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2027-01-17T12:00:00.000Z') },
    ];
    expect(calcularEstadosCuotas(cuotas, 0, AHORA)).toEqual(['VENCIDA', 'PENDIENTE', 'PENDIENTE']);
    expect(calcularEstadosCuotas(cuotas, 30_000_000, AHORA)).toEqual(['PAGADA', 'PENDIENTE', 'PENDIENTE']);
    expect(calcularEstadosCuotas(cuotas, 90_000_000, AHORA)).toEqual(['PAGADA', 'PAGADA', 'PAGADA']);
  });

  it('calcula el estado del crédito', () => {
    const futuras = [
      { monto: 60_000_000, fechaVencimiento: new Date('2027-01-17T12:00:00.000Z') },
      { monto: 60_000_000, fechaVencimiento: new Date('2027-02-17T12:00:00.000Z') },
    ];
    expect(calcularEstadoCredito({ montoTotal: 120_000_000, totalAbonado: 0, cuotas: futuras, ahora: AHORA })).toBe('PENDIENTE');
    expect(calcularEstadoCredito({ montoTotal: 120_000_000, totalAbonado: 30_000_000, cuotas: futuras, ahora: AHORA })).toBe('PARCIAL');
    expect(calcularEstadoCredito({ montoTotal: 120_000_000, totalAbonado: 120_000_000, cuotas: futuras, ahora: AHORA })).toBe('PAGADO');

    const vencidas = [
      { monto: 60_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 60_000_000, fechaVencimiento: new Date('2027-02-17T12:00:00.000Z') },
    ];
    expect(calcularEstadoCredito({ montoTotal: 120_000_000, totalAbonado: 30_000_000, cuotas: vencidas, ahora: AHORA })).toBe('EN_MORA');
  });

  it('calcula días de atraso de la primera cuota vencida impaga', () => {
    const cuotas = [
      { monto: 30_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2026-12-10T12:00:00.000Z') },
    ];
    expect(diasDeAtraso(cuotas, 30_000_000, AHORA)).toBe(7);
    expect(diasDeAtraso(cuotas, 60_000_000, AHORA)).toBe(0);
  });

  it('ganancia realizada proporcional al abono (ejemplo de la documentación)', () => {
    const credito = { montoCapital: 100_000_000, montoInteres: 20_000_000, montoTotal: 120_000_000, estado: 'PARCIAL' as const };
    const cuotas = [
      { monto: 30_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2026-12-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2027-01-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2027-02-17T12:00:00.000Z') },
    ];

    const parcial = calcularResumenCredito(credito, 30_000_000, cuotas, AHORA);
    expect(parcial.gananciaRealizada).toBe(5_000_000);
    expect(parcial.gananciaPendiente).toBe(15_000_000);
    expect(parcial.saldo).toBe(90_000_000);
    expect(parcial.perdidaRealizada).toBe(0);

    const pagado = calcularResumenCredito({ ...credito, estado: 'PAGADO' }, 120_000_000, cuotas, AHORA);
    expect(pagado.gananciaRealizada).toBe(20_000_000);
    expect(pagado.gananciaPendiente).toBe(0);
    expect(pagado.saldo).toBe(0);
    expect(pagado.estadoEfectivo).toBe('PAGADO');
  });

  it('crédito castigado genera pérdida realizada por el capital no recuperado', () => {
    const credito = { montoCapital: 100_000_000, montoInteres: 20_000_000, montoTotal: 120_000_000, estado: 'CASTIGADO' as const };
    const cuotas = [{ monto: 120_000_000, fechaVencimiento: new Date('2027-01-17T12:00:00.000Z') }];
    const resumen = calcularResumenCredito(credito, 0, cuotas, AHORA);
    expect(resumen.perdidaRealizada).toBe(100_000_000);
    expect(resumen.perdidaPotencial).toBe(0);
    expect(resumen.estadoEfectivo).toBe('CASTIGADO');
  });

  it('crédito en mora de más de 90 días genera pérdida potencial', () => {
    const credito = { montoCapital: 100_000_000, montoInteres: 20_000_000, montoTotal: 120_000_000, estado: 'EN_MORA' as const };
    const vieja = [{ monto: 120_000_000, fechaVencimiento: new Date('2026-08-01T12:00:00.000Z') }];
    const resumen = calcularResumenCredito(credito, 0, vieja, AHORA);
    expect(resumen.diasAtraso).toBeGreaterThan(90);
    expect(resumen.perdidaPotencial).toBe(120_000_000);
  });
});
