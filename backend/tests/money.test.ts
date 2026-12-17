import { describe, expect, it } from 'vitest';
import { formatCOP, roundToPeso, splitAmount, toCents, toPesos } from '../src/utils/money';

describe('money', () => {
  it('convierte pesos a centavos sin errores de flotante', () => {
    expect(toCents(1234.56)).toBe(123456);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  it('convierte centavos a pesos', () => {
    expect(toPesos(123456)).toBe(1234.56);
  });

  it('redondea al peso más cercano', () => {
    expect(roundToPeso(123449)).toBe(123400);
    expect(roundToPeso(123450)).toBe(123500);
  });

  it('formatea en pesos colombianos sin decimales', () => {
    const formatted = formatCOP(123456700);
    expect(formatted).toContain('1.234.567');
    expect(formatted).not.toContain(',00');
  });

  it('reparte montos sin perder centavos', () => {
    const parts = splitAmount(100000, 3);
    expect(parts).toEqual([33333, 33333, 33334]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100000);
  });
});
