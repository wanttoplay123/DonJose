import { describe, expect, it } from 'vitest';
import {
  esFechaCalendarioValida,
  fechaHoyBogota,
  resolverPeriodo,
} from '../src/utils/periodos';

const AHORA = new Date('2026-12-17T18:00:00.000Z'); // 13:00 en Colombia

describe('períodos de ganancias', () => {
  it('valida fechas de calendario reales', () => {
    expect(esFechaCalendarioValida('2026-12-17')).toBe(true);
    expect(esFechaCalendarioValida('2028-02-29')).toBe(true);
    expect(esFechaCalendarioValida('2026-02-29')).toBe(false);
    expect(esFechaCalendarioValida('2026-13-01')).toBe(false);
    expect(esFechaCalendarioValida('2026-04-31')).toBe(false);
    expect(esFechaCalendarioValida('17-12-2026')).toBe(false);
  });

  it('calcula el día calendario en Colombia aunque en UTC ya sea el día siguiente', () => {
    expect(fechaHoyBogota(new Date('2026-12-18T03:30:00.000Z'))).toBe('2026-12-17');
    expect(fechaHoyBogota(new Date('2026-12-18T04:59:59.999Z'))).toBe('2026-12-17');
    expect(fechaHoyBogota(new Date('2026-12-18T05:00:00.000Z'))).toBe('2026-12-18');
  });

  it('resuelve el día en hora Colombia con corte al ahora', () => {
    const r = resolverPeriodo({ periodo: 'dia', fecha: '2026-12-17' }, AHORA);
    expect(r.etiqueta).toBe('Día · 17 dic 2026');
    expect(r.desde?.toISOString()).toBe('2026-12-17T05:00:00.000Z');
    expect(r.hastaExclusivo?.toISOString()).toBe('2026-12-18T05:00:00.000Z');
    expect(r.corte.toISOString()).toBe(AHORA.toISOString());
    expect(r.desdeFecha).toBe('2026-12-17');
    expect(r.hastaFecha).toBe('2026-12-17');
  });

  it('un día histórico cierra a las 23:59:59.999 hora Colombia', () => {
    const r = resolverPeriodo({ periodo: 'dia', fecha: '2026-12-10' }, AHORA);
    expect(r.corte.toISOString()).toBe('2026-12-11T04:59:59.999Z');
  });

  it('la semana va de lunes a domingo', () => {
    const jueves = resolverPeriodo({ periodo: 'semana', fecha: '2026-12-17' }, AHORA);
    expect(jueves.desdeFecha).toBe('2026-12-14');
    expect(jueves.hastaFecha).toBe('2026-12-20');
    expect(jueves.etiqueta).toBe('Semana del 14 al 20 dic 2026');

    const domingo = resolverPeriodo({ periodo: 'semana', fecha: '2026-12-20' }, AHORA);
    expect(domingo.desdeFecha).toBe('2026-12-14');
    expect(domingo.hastaFecha).toBe('2026-12-20');

    const lunes = resolverPeriodo({ periodo: 'semana', fecha: '2026-12-21' }, AHORA);
    expect(lunes.desdeFecha).toBe('2026-12-21');
    expect(lunes.hastaFecha).toBe('2026-12-27');

    const cambioDeAnio = resolverPeriodo({ periodo: 'semana', fecha: '2026-12-31' }, AHORA);
    expect(cambioDeAnio.desdeFecha).toBe('2026-12-28');
    expect(cambioDeAnio.hastaFecha).toBe('2027-01-03');
    expect(cambioDeAnio.etiqueta).toBe('Semana del 28 dic 2026 al 3 ene 2027');
  });

  it('resuelve mes, trimestre, semestre y año', () => {
    const mes = resolverPeriodo({ periodo: 'mes', fecha: '2026-12-17' }, AHORA);
    expect(mes).toMatchObject({
      desdeFecha: '2026-12-01',
      hastaFecha: '2026-12-31',
      etiqueta: 'Mes · diciembre 2026',
    });
    expect(mes.desde?.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(mes.hastaExclusivo?.toISOString()).toBe('2027-01-01T05:00:00.000Z');

    const tri4 = resolverPeriodo({ periodo: 'trimestre', fecha: '2026-12-17' }, AHORA);
    expect(tri4).toMatchObject({
      desdeFecha: '2026-10-01',
      hastaFecha: '2026-12-31',
      etiqueta: '4.º trimestre 2026 (oct–dic)',
    });
    expect(tri4.hastaExclusivo?.toISOString()).toBe('2027-01-01T05:00:00.000Z');

    const tri1 = resolverPeriodo({ periodo: 'trimestre', fecha: '2026-02-10' }, AHORA);
    expect(tri1).toMatchObject({
      desdeFecha: '2026-01-01',
      hastaFecha: '2026-03-31',
      etiqueta: '1.er trimestre 2026 (ene–mar)',
    });

    const tri3 = resolverPeriodo({ periodo: 'trimestre', fecha: '2026-07-01' }, AHORA);
    expect(tri3.etiqueta).toBe('3.er trimestre 2026 (jul–sep)');

    const sem1 = resolverPeriodo({ periodo: 'semestre', fecha: '2026-06-30' }, AHORA);
    expect(sem1).toMatchObject({
      desdeFecha: '2026-01-01',
      hastaFecha: '2026-06-30',
      etiqueta: '1.er semestre 2026 (ene–jun)',
    });

    const sem2 = resolverPeriodo({ periodo: 'semestre', fecha: '2026-07-01' }, AHORA);
    expect(sem2).toMatchObject({
      desdeFecha: '2026-07-01',
      hastaFecha: '2026-12-31',
      etiqueta: '2.º semestre 2026 (jul–dic)',
    });
    expect(sem2.hastaExclusivo?.toISOString()).toBe('2027-01-01T05:00:00.000Z');

    const anio = resolverPeriodo({ periodo: 'anio', fecha: '2026-12-17' }, AHORA);
    expect(anio).toMatchObject({
      desdeFecha: '2026-01-01',
      hastaFecha: '2026-12-31',
      etiqueta: 'Año 2026',
    });
    expect(anio.hastaExclusivo?.toISOString()).toBe('2027-01-01T05:00:00.000Z');
  });

  it('resuelve rango personalizado inclusivo', () => {
    const r = resolverPeriodo(
      { periodo: 'personalizado', desde: '2026-12-01', hasta: '2026-12-17' },
      AHORA,
    );
    expect(r.etiqueta).toBe('Del 1 dic 2026 al 17 dic 2026');
    expect(r.desde?.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(r.hastaExclusivo?.toISOString()).toBe('2026-12-18T05:00:00.000Z');
    expect(r.corte.toISOString()).toBe(AHORA.toISOString());

    const unDia = resolverPeriodo(
      { periodo: 'personalizado', desde: '2026-12-10', hasta: '2026-12-10' },
      AHORA,
    );
    expect(unDia.etiqueta).toBe('Día · 10 dic 2026');
    expect(unDia.corte.toISOString()).toBe('2026-12-11T04:59:59.999Z');

    expect(() =>
      resolverPeriodo({ periodo: 'personalizado', desde: '2026-12-18', hasta: '2026-12-10' }, AHORA),
    ).toThrow();
  });

  it('todo el histórico usa ahora como corte', () => {
    const r = resolverPeriodo({ periodo: 'todo' }, AHORA);
    expect(r.etiqueta).toBe('Todo el histórico');
    expect(r.desde).toBeNull();
    expect(r.hastaExclusivo).toBeNull();
    expect(r.corte).toBe(AHORA);
  });

  it('un período futuro no incluye movimientos posteriores al ahora', () => {
    const r = resolverPeriodo({ periodo: 'dia', fecha: '2027-01-05' }, AHORA);
    expect(r.desde?.toISOString()).toBe('2027-01-05T05:00:00.000Z');
    expect(r.corte).toBe(AHORA);
  });
});
