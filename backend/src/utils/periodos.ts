/**
 * Resolución de períodos para reportes de ganancias.
 * Los cortes se calculan en hora de Colombia (America/Bogota, UTC-5 todo el año).
 */

export const PERIODOS_GANANCIAS = [
  'todo',
  'dia',
  'semana',
  'mes',
  'trimestre',
  'semestre',
  'anio',
  'personalizado',
] as const;

export type PeriodoGanancias = (typeof PERIODOS_GANANCIAS)[number];

export interface EntradaPeriodo {
  periodo: PeriodoGanancias;
  /** Fecha de referencia YYYY-MM-DD para presets (por defecto hoy en Colombia). */
  fecha?: string;
  /** Rango personalizado inclusivo YYYY-MM-DD. */
  desde?: string;
  hasta?: string;
}

export interface PeriodoResuelto {
  periodo: PeriodoGanancias;
  etiqueta: string;
  fechaReferencia: string | null;
  desdeFecha: string | null;
  hastaFecha: string | null;
  /** Inicio inclusivo del período (00:00 hora Colombia). */
  desde: Date | null;
  /** Inicio exclusivo del día siguiente al período (00:00 hora Colombia). */
  hastaExclusivo: Date | null;
  /** Instante de evaluación: mínimo entre el final del período y "ahora". */
  corte: Date;
}

const OFFSET_BOGOTA_MS = 5 * 60 * 60 * 1000;
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function esFechaCalendarioValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [anio, mes, dia] = valor.split('-').map(Number);
  if (anio < 1900 || mes < 1 || mes > 12 || dia < 1) return false;
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return dia <= ultimoDia;
}

export function fechaHoyBogota(ahora = new Date()): string {
  return new Date(ahora.getTime() - OFFSET_BOGOTA_MS).toISOString().slice(0, 10);
}

function partesFecha(fecha: string): [number, number, number] {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return [anio, mes, dia];
}

function aFechaISO(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = partesFecha(fecha);
  return aFechaISO(new Date(Date.UTC(anio, mes - 1, dia + dias)));
}

/** 00:00 en Colombia (UTC-5) equivale a 05:00 UTC del mismo día calendario. */
function inicioDiaBogota(fecha: string): Date {
  const [anio, mes, dia] = partesFecha(fecha);
  return new Date(Date.UTC(anio, mes - 1, dia, 5, 0, 0, 0));
}

function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = partesFecha(fecha);
  return `${dia} ${MESES_CORTOS[mes - 1]} ${anio}`;
}

function ordinal(numero: number): string {
  return numero === 1 || numero === 3 ? `${numero}.er` : `${numero}.º`;
}

/**
 * Convierte un preset o rango personalizado en fechas y límites UTC concretos.
 * Lanza Error si recibe fechas inválidas (la validación HTTP ocurre antes con Zod).
 */
export function resolverPeriodo(entrada: EntradaPeriodo, ahora = new Date()): PeriodoResuelto {
  if (entrada.periodo === 'todo') {
    return {
      periodo: 'todo',
      etiqueta: 'Todo el histórico',
      fechaReferencia: null,
      desdeFecha: null,
      hastaFecha: null,
      desde: null,
      hastaExclusivo: null,
      corte: ahora,
    };
  }

  if (entrada.periodo === 'personalizado') {
    const { desde, hasta } = entrada;
    if (!desde || !hasta || !esFechaCalendarioValida(desde) || !esFechaCalendarioValida(hasta)) {
      throw new Error('Rango personalizado inválido.');
    }
    if (desde > hasta) throw new Error('La fecha hasta no puede ser anterior a la fecha desde.');

    const finExclusivo = sumarDias(hasta, 1);
    const hastaExclusivo = inicioDiaBogota(finExclusivo);
    const limite = new Date(hastaExclusivo.getTime() - 1);
    return {
      periodo: 'personalizado',
      etiqueta:
        desde === hasta ? `Día · ${fechaCorta(desde)}` : `Del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`,
      fechaReferencia: null,
      desdeFecha: desde,
      hastaFecha: hasta,
      desde: inicioDiaBogota(desde),
      hastaExclusivo,
      corte: limite.getTime() < ahora.getTime() ? limite : ahora,
    };
  }

  const fechaReferencia = entrada.fecha ?? fechaHoyBogota(ahora);
  if (!esFechaCalendarioValida(fechaReferencia)) {
    throw new Error('Fecha de referencia inválida.');
  }
  const [anio, mes, dia] = partesFecha(fechaReferencia);

  let desdeFecha: string;
  let finExclusivoFecha: string;
  let hastaFecha: string;
  let etiqueta: string;

  switch (entrada.periodo) {
    case 'dia': {
      desdeFecha = fechaReferencia;
      finExclusivoFecha = sumarDias(fechaReferencia, 1);
      hastaFecha = fechaReferencia;
      etiqueta = `Día · ${fechaCorta(fechaReferencia)}`;
      break;
    }
    case 'semana': {
      const diaSemana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay(); // 0 = domingo
      const offsetLunes = (diaSemana + 6) % 7;
      desdeFecha = sumarDias(fechaReferencia, -offsetLunes);
      const finSemana = sumarDias(desdeFecha, 6);
      finExclusivoFecha = sumarDias(desdeFecha, 7);
      hastaFecha = finSemana;
      etiqueta =
        desdeFecha.slice(0, 4) === finSemana.slice(0, 4)
          ? `Semana del ${Number(desdeFecha.slice(8, 10))} al ${fechaCorta(finSemana)}`
          : `Semana del ${fechaCorta(desdeFecha)} al ${fechaCorta(finSemana)}`;
      break;
    }
    case 'mes': {
      const inicio = new Date(Date.UTC(anio, mes - 1, 1));
      const fin = new Date(Date.UTC(anio, mes, 1));
      desdeFecha = aFechaISO(inicio);
      finExclusivoFecha = aFechaISO(fin);
      hastaFecha = sumarDias(finExclusivoFecha, -1);
      etiqueta = `Mes · ${MESES_LARGOS[mes - 1]} ${anio}`;
      break;
    }
    case 'trimestre': {
      const trimestre = Math.floor((mes - 1) / 3) + 1;
      const mesInicio = (trimestre - 1) * 3 + 1;
      const inicio = new Date(Date.UTC(anio, mesInicio - 1, 1));
      const fin = new Date(Date.UTC(anio, mesInicio - 1 + 3, 1));
      desdeFecha = aFechaISO(inicio);
      finExclusivoFecha = aFechaISO(fin);
      hastaFecha = sumarDias(finExclusivoFecha, -1);
      etiqueta = `${ordinal(trimestre)} trimestre ${anio} (${MESES_CORTOS[mesInicio - 1]}–${MESES_CORTOS[mesInicio + 1]})`;
      break;
    }
    case 'semestre': {
      const semestre = mes <= 6 ? 1 : 2;
      const mesInicio = (semestre - 1) * 6 + 1;
      const inicio = new Date(Date.UTC(anio, mesInicio - 1, 1));
      const fin = new Date(Date.UTC(anio, mesInicio - 1 + 6, 1));
      desdeFecha = aFechaISO(inicio);
      finExclusivoFecha = aFechaISO(fin);
      hastaFecha = sumarDias(finExclusivoFecha, -1);
      etiqueta = `${ordinal(semestre)} semestre ${anio} (${MESES_CORTOS[mesInicio - 1]}–${MESES_CORTOS[mesInicio + 4]})`;
      break;
    }
    case 'anio': {
      desdeFecha = `${anio}-01-01`;
      finExclusivoFecha = `${anio + 1}-01-01`;
      hastaFecha = `${anio}-12-31`;
      etiqueta = `Año ${anio}`;
      break;
    }
    default:
      throw new Error('Período no soportado.');
  }

  const hastaExclusivo = inicioDiaBogota(finExclusivoFecha);
  const limite = new Date(hastaExclusivo.getTime() - 1);
  return {
    periodo: entrada.periodo,
    etiqueta,
    fechaReferencia,
    desdeFecha,
    hastaFecha,
    desde: inicioDiaBogota(desdeFecha),
    hastaExclusivo,
    corte: limite.getTime() < ahora.getTime() ? limite : ahora,
  };
}
