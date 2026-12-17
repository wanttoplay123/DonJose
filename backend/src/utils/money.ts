/**
 * Utilidades de dinero.
 * Todos los montos internos están en centavos de COP (enteros).
 */

/** Convierte pesos (ej. 1234.56) a centavos (123456). */
export function toCents(pesos: number): number {
  return Math.round(pesos * 100);
}

/** Convierte centavos a pesos (número). */
export function toPesos(cents: number): number {
  return cents / 100;
}

/** Redondea un monto en centavos al peso más cercano. */
export function roundToPeso(cents: number): number {
  return Math.round(cents / 100) * 100;
}

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** Formatea centavos como pesos colombianos: 123456700 -> "$ 1.234.567". */
export function formatCOP(cents: number): string {
  return copFormatter.format(Math.round(cents / 100));
}

/**
 * Reparte un monto en `n` partes iguales sin perder centavos.
 * La diferencia por redondeo se suma a la última parte.
 */
export function splitAmount(total: number, n: number): number[] {
  if (n <= 0) throw new Error('El número de partes debe ser mayor que cero');
  const base = Math.floor(total / n);
  const parts = Array<number>(n).fill(base);
  parts[n - 1] += total - base * n;
  return parts;
}
