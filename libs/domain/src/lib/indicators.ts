/** Taux : jamais 0 % à la place de « données insuffisantes » (R-T-8, C-D-7). */
export interface Rate {
  value: number | null;
  numerator: number;
  denominator: number;
  reason?: 'NO_DATA' | 'TOO_FEW';
}

export function rate(numerator: number, denominator: number, minDenominator = 1): Rate {
  if (denominator <= 0) return { value: null, numerator, denominator, reason: 'NO_DATA' };
  if (denominator < minDenominator) return { value: null, numerator, denominator, reason: 'TOO_FEW' };
  return { value: numerator / denominator, numerator, denominator };
}

/** Agrégation : somme des numérateurs / somme des dénominateurs (jamais moyenne de taux). */
export function aggregateRates(rates: readonly Rate[]): Rate {
  const n = rates.reduce((a, r) => a + r.numerator, 0);
  const d = rates.reduce((a, r) => a + r.denominator, 0);
  return rate(n, d);
}

export function percent(r: Rate): number | null {
  return r.value === null ? null : Math.round(r.value * 100);
}
