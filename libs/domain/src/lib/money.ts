/** Montant entier dans la plus petite unité de la devise (R-T-6, ADR 0012). */
export interface Money {
  readonly amountMinor: number;
  readonly currency: string;
}

export interface CurrencyInfo {
  code: string;
  minorUnits: number;
  displaySymbol: string;
}

export function money(amountMinor: number, currency: string): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Montant non entier : ${amountMinor}`);
  }
  return { amountMinor, currency };
}

function sameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new TypeError(`Devises différentes : ${a.currency} / ${b.currency}`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function sumMoney(items: readonly Money[], currency: string): Money {
  return items.reduce((acc, m) => addMoney(acc, m), money(0, currency));
}

/** Arrondi bancaire (demi au pair) d'une valeur en unités mineures. */
export function roundMoney(valueMinor: number): number {
  const floor = Math.floor(valueMinor);
  const diff = valueMinor - floor;
  if (Math.abs(diff - 0.5) < 1e-9) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(valueMinor);
}

export function multiplyMoney(m: Money, factor: number): Money {
  return money(roundMoney(m.amountMinor * factor), m.currency);
}

export function formatMoney(m: Money, locale: string, info: CurrencyInfo): string {
  const major = m.amountMinor / 10 ** info.minorUnits;
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: info.minorUnits,
    maximumFractionDigits: info.minorUnits,
  }).format(major);
  return `${n} ${info.displaySymbol}`;
}
