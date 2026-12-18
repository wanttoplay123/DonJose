export function formatCOP(cents: number): string {
  const pesos = Math.round((cents ?? 0) / 100);
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(pesos);
}

export function formatCOPCompact(cents: number): string {
  const pesos = Math.round((cents ?? 0) / 100);
  const abs = Math.abs(pesos);
  const signo = pesos < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1);
    return `${signo}$${val}M`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000);
    return `${signo}$${val}k`;
  }
  return `${signo}$${abs}`;
}

export function pesosACentavos(pesos: number): number {
  return Math.round(pesos * 100);
}

export function centavosAPesos(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatFecha(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

export function formatFechaCorta(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    timeZone: 'America/Bogota',
  });
}

/** Fecha compacta para tablas: «18 nov 26». */
export function formatFechaCortaAnio(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const partes = new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    timeZone: 'America/Bogota',
  }).formatToParts(new Date(iso));
  const dia = partes.find((p) => p.type === 'day')?.value ?? '';
  const mes = (partes.find((p) => p.type === 'month')?.value ?? '').replace('.', '');
  const anio = partes.find((p) => p.type === 'year')?.value ?? '';
  return `${dia} ${mes} ${anio}`;
}

export function formatFechaHora(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}

export function formatPorcentaje(valor: number | null | undefined): string {
  if (valor == null) return '—';
  return `${Number(valor.toFixed(2))}%`;
}

/** Tasa del crédito: porcentaje si es porcentual, «Interés fijo» si el interés fue por monto fijo. */
export function formatTasaInteres(valor: number | null | undefined): string {
  return valor == null ? 'Interés fijo' : formatPorcentaje(valor);
}

/** Calcula porcentaje de avance entero consistente (0% solo si abonado=0, 100% solo si saldo<=0). */
export function calcularPorcentajeCobro(abonado: number, total: number, saldo: number): number {
  if (total <= 0 || abonado <= 0) return 0;
  if (saldo <= 0 || abonado >= total) return 100;
  const pct = Math.round((abonado / total) * 100);
  return Math.max(1, Math.min(99, pct));
}

export function hoyISO(): string {
  const ahora = new Date();
  const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/** Devuelve YYYY-MM-DD en zona horaria America/Bogota. */
export function toBogotaDateKey(iso: string | Date): string {
  const fecha = typeof iso === 'string' ? new Date(iso) : iso;
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);
  const y = partes.find((p) => p.type === 'year')?.value ?? '1970';
  const m = partes.find((p) => p.type === 'month')?.value ?? '01';
  const d = partes.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function inicialesNombre(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export const ETIQUETAS_ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PARCIAL: 'Abonando',
  PAGADO: 'Pagado',
  EN_MORA: 'En mora',
  CASTIGADO: 'Castigado',
  VENCIDA: 'Vencida',
  PAGADA: 'Pagada',
};

export const ETIQUETAS_METODO: Record<string, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  TARJETA: 'Tarjeta',
  OTRO: 'Otro',
};
