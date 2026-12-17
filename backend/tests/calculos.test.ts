import { describe, expect, it } from 'vitest';
import {
  calcularEstadosCuotas,
  calcularEstadoCredito,
  calcularMontoInteres,
  calcularResumenCredito,
  calcularResumenCreditoPeriodo,
  diasDeAtraso,
  sumarMeses,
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

    const exactamente90 = [{ monto: 120_000_000, fechaVencimiento: new Date('2026-09-18T12:00:00.000Z') }];
    const resumen90 = calcularResumenCredito(credito, 0, exactamente90, AHORA);
    expect(resumen90.diasAtraso).toBe(90);
    expect(resumen90.perdidaPotencial).toBe(0);

    const noventaYUnDias = [{ monto: 120_000_000, fechaVencimiento: new Date('2026-09-17T12:00:00.000Z') }];
    expect(calcularResumenCredito(credito, 0, noventaYUnDias, AHORA).perdidaPotencial).toBe(120_000_000);
  });

  it('suma meses sin desbordar al mes siguiente', () => {
    expect(sumarMeses(new Date('2026-01-31T12:00:00.000Z'), 1).toISOString()).toBe('2026-02-28T12:00:00.000Z');
    expect(sumarMeses(new Date('2028-01-31T12:00:00.000Z'), 1).toISOString()).toBe('2028-02-29T12:00:00.000Z');
    expect(sumarMeses(new Date('2026-03-31T12:00:00.000Z'), -1).toISOString()).toBe('2026-02-28T12:00:00.000Z');
    expect(sumarMeses(new Date('2026-12-17T12:00:00.000Z'), 4).toISOString()).toBe('2027-04-17T12:00:00.000Z');
  });

  it('redondea el interés porcentual al peso y respeta el interés manual', () => {
    expect(calcularMontoInteres(33_333_300, 15)).toBe(5_000_000);
    expect(calcularMontoInteres(33_333_300, 1)).toBe(333_300);
    expect(calcularMontoInteres(10_000_000, 20, 1_234_500)).toBe(1_234_500);
    expect(calcularMontoInteres(10_000_000, null, null)).toBe(0);
  });

  it('un abono que cubre la cuota vencida saca al crédito de mora', () => {
    const cuotas = [
      { monto: 30_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 30_000_000, fechaVencimiento: new Date('2026-12-17T12:00:00.000Z') },
    ];
    expect(
      calcularEstadoCredito({ montoTotal: 60_000_000, totalAbonado: 10_000_000, cuotas, ahora: AHORA }),
    ).toBe('EN_MORA');
    expect(
      calcularEstadoCredito({ montoTotal: 60_000_000, totalAbonado: 30_000_000, cuotas, ahora: AHORA }),
    ).toBe('PARCIAL');
    expect(
      calcularEstadoCredito({ montoTotal: 60_000_000, totalAbonado: 60_000_000, cuotas, ahora: AHORA }),
    ).toBe('PAGADO');
  });

  it('castigo con abono parcial: ganancia proporcional y pérdida por capital no recuperado', () => {
    const credito = {
      montoCapital: 80_000_000,
      montoInteres: 20_000_000,
      montoTotal: 100_000_000,
      estado: 'CASTIGADO' as const,
    };
    const cuotas = [{ monto: 50_000_000, fechaVencimiento: new Date('2026-10-17T12:00:00.000Z') }];
    const resumen = calcularResumenCredito(credito, 20_000_000, cuotas, AHORA);
    expect(resumen.saldo).toBe(80_000_000);
    expect(resumen.gananciaRealizada).toBe(4_000_000);
    expect(resumen.gananciaPendiente).toBe(0);
    expect(resumen.capitalNoRecuperado).toBe(64_000_000);
    expect(resumen.perdidaRealizada).toBe(64_000_000);
    expect(resumen.perdidaPotencial).toBe(0);
    expect(resumen.estadoEfectivo).toBe('CASTIGADO');
  });
});

describe('cálculos por período (ganancias y pérdidas)', () => {
  const creditoBase = {
    montoCapital: 100_000_000,
    montoInteres: 20_000_000,
    montoTotal: 120_000_000,
    estado: 'PARCIAL' as const,
    fechaCastigo: null,
    cuotas: [
      { monto: 60_000_000, fechaVencimiento: new Date('2026-11-17T12:00:00.000Z') },
      { monto: 60_000_000, fechaVencimiento: new Date('2027-01-17T12:00:00.000Z') },
    ],
    abonos: [
      { monto: 30_000_000, fecha: new Date('2026-11-01T12:00:00.000Z') },
      { monto: 30_000_000, fecha: new Date('2026-12-10T12:00:00.000Z') },
      { monto: 60_000_000, fecha: new Date('2027-01-05T12:00:00.000Z') },
    ],
  };

  it('separa movimiento del período y saldos al corte sin contar abonos futuros', () => {
    const diciembre = calcularResumenCreditoPeriodo(creditoBase, {
      desde: new Date('2026-12-01T05:00:00.000Z'),
      corte: AHORA,
    });
    expect(diciembre.abonado).toBe(30_000_000);
    expect(diciembre.abonadoAcumulado).toBe(60_000_000);
    expect(diciembre.saldo).toBe(60_000_000);
    expect(diciembre.gananciaRealizada).toBe(5_000_000);
    expect(diciembre.gananciaPendiente).toBe(10_000_000);
    expect(diciembre.estadoEfectivo).toBe('PARCIAL');
    expect(diciembre.saldo + diciembre.abonadoAcumulado).toBe(creditoBase.montoTotal);

    const todo = calcularResumenCreditoPeriodo(creditoBase, { desde: null, corte: AHORA });
    expect(todo.abonado).toBe(60_000_000);
    expect(todo.abonadoAcumulado).toBe(60_000_000);
    expect(todo.gananciaRealizada).toBe(10_000_000);
    expect(todo.gananciaPendiente).toBe(10_000_000);

    const noviembre = calcularResumenCreditoPeriodo(creditoBase, {
      desde: new Date('2026-11-01T05:00:00.000Z'),
      corte: new Date('2026-11-30T23:59:59.999Z'),
    });
    expect(noviembre.abonado).toBe(30_000_000);
    expect(noviembre.abonadoAcumulado).toBe(30_000_000);
    expect(noviembre.gananciaRealizada).toBe(5_000_000);
    expect(noviembre.gananciaPendiente).toBe(15_000_000);
    expect(noviembre.saldo).toBe(90_000_000);
    expect(noviembre.estadoEfectivo).toBe('EN_MORA');
    expect(noviembre.diasAtraso).toBe(13);
    expect(noviembre.perdidaPotencial).toBe(0);

    const octubre = calcularResumenCreditoPeriodo(creditoBase, {
      desde: new Date('2026-10-01T05:00:00.000Z'),
      corte: new Date('2026-10-31T23:59:59.999Z'),
    });
    expect(octubre.abonado).toBe(0);
    expect(octubre.gananciaRealizada).toBe(0);
    expect(octubre.gananciaPendiente).toBe(20_000_000);
    expect(octubre.estadoEfectivo).toBe('PENDIENTE');
  });

  it('la pérdida realizada se reconoce en el período del castigo', () => {
    const credito = {
      montoCapital: 80_000_000,
      montoInteres: 20_000_000,
      montoTotal: 100_000_000,
      estado: 'CASTIGADO' as const,
      fechaCastigo: new Date('2026-11-15T12:00:00.000Z'),
      cuotas: [{ monto: 50_000_000, fechaVencimiento: new Date('2026-10-17T12:00:00.000Z') }],
      abonos: [{ monto: 20_000_000, fecha: new Date('2026-10-01T12:00:00.000Z') }],
    };

    const noviembre = calcularResumenCreditoPeriodo(credito, {
      desde: new Date('2026-11-01T05:00:00.000Z'),
      corte: AHORA,
    });
    expect(noviembre.abonado).toBe(0);
    expect(noviembre.gananciaRealizada).toBe(0);
    expect(noviembre.gananciaPendiente).toBe(0);
    expect(noviembre.saldo).toBe(80_000_000);
    expect(noviembre.capitalNoRecuperado).toBe(64_000_000);
    expect(noviembre.perdidaRealizada).toBe(64_000_000);
    expect(noviembre.perdidaPotencial).toBe(0);
    expect(noviembre.estadoEfectivo).toBe('CASTIGADO');

    const octubre = calcularResumenCreditoPeriodo(credito, {
      desde: new Date('2026-10-01T05:00:00.000Z'),
      corte: new Date('2026-10-31T23:59:59.999Z'),
    });
    expect(octubre.abonado).toBe(20_000_000);
    expect(octubre.gananciaRealizada).toBe(4_000_000);
    expect(octubre.gananciaPendiente).toBe(16_000_000);
    expect(octubre.perdidaRealizada).toBe(0);
    expect(octubre.estadoEfectivo).toBe('EN_MORA');

    const diciembre = calcularResumenCreditoPeriodo(credito, {
      desde: new Date('2026-12-01T05:00:00.000Z'),
      corte: AHORA,
    });
    expect(diciembre.perdidaRealizada).toBe(0);
    expect(diciembre.estadoEfectivo).toBe('CASTIGADO');

    const todo = calcularResumenCreditoPeriodo(credito, { desde: null, corte: AHORA });
    expect(todo.gananciaRealizada).toBe(4_000_000);
    expect(todo.perdidaRealizada).toBe(64_000_000);
    expect(todo.gananciaPendiente).toBe(0);
  });

  it('la pérdida potencial usa los días de atraso al corte y excluye abonos posteriores', () => {
    const credito = {
      montoCapital: 100_000_000,
      montoInteres: 20_000_000,
      montoTotal: 120_000_000,
      estado: 'EN_MORA' as const,
      fechaCastigo: null,
      cuotas: [{ monto: 120_000_000, fechaVencimiento: new Date('2026-08-01T12:00:00.000Z') }],
      abonos: [{ monto: 120_000_000, fecha: new Date('2026-11-20T12:00:00.000Z') }],
    };

    const a90Dias = calcularResumenCreditoPeriodo(credito, {
      desde: null,
      corte: new Date('2026-10-30T12:00:00.000Z'),
    });
    expect(a90Dias.diasAtraso).toBe(90);
    expect(a90Dias.perdidaPotencial).toBe(0);
    expect(a90Dias.saldo).toBe(120_000_000);

    const a91Dias = calcularResumenCreditoPeriodo(credito, {
      desde: null,
      corte: new Date('2026-10-31T12:00:00.000Z'),
    });
    expect(a91Dias.diasAtraso).toBe(91);
    expect(a91Dias.perdidaPotencial).toBe(120_000_000);
    expect(a91Dias.abonadoAcumulado).toBe(0);
    expect(a91Dias.estadoEfectivo).toBe('EN_MORA');

    const noviembre = calcularResumenCreditoPeriodo(credito, {
      desde: new Date('2026-11-01T05:00:00.000Z'),
      corte: AHORA,
    });
    expect(noviembre.abonado).toBe(120_000_000);
    expect(noviembre.gananciaRealizada).toBe(20_000_000);
    expect(noviembre.gananciaPendiente).toBe(0);
    expect(noviembre.saldo).toBe(0);
    expect(noviembre.perdidaPotencial).toBe(0);
    expect(noviembre.estadoEfectivo).toBe('PAGADO');
  });
});
