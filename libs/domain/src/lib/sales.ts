import { compareDates, diffDays, type LocalDate } from './time';

export interface AgeBracket {
  id: string;
  code: string;
  label: string;
  minDays: number;
  /** Inclus ; null = sans limite. */
  maxDays: number | null;
}

/** R-V-2 : tranche d'âge d'un sujet né le `hatchedOn` à la date `on`. */
export function bracketFor(
  brackets: readonly AgeBracket[],
  hatchedOn: LocalDate,
  on: LocalDate,
): AgeBracket | null {
  const age = diffDays(on, hatchedOn);
  return (
    [...brackets]
      .sort((a, b) => a.minDays - b.minDays)
      .find((b) => age >= b.minDays && (b.maxDays === null || age <= b.maxDays)) ?? null
  );
}

export type ProductKind = 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG';
export type Sex = 'MIXED' | 'MALE' | 'FEMALE';

export interface PriceItem {
  breedId: string | null;
  product: ProductKind;
  ageBracketId: string | null;
  sex: Sex;
  unitPriceMinor: number;
  validFrom: LocalDate;
  validTo: LocalDate | null;
}

/** R-V-1 : prix applicable à une date, race puis repli « toutes races », sexe puis « mixte ». */
export function resolvePrice(
  items: readonly PriceItem[],
  q: { breedId: string; product: ProductKind; ageBracketId: string | null; sex: Sex; on: LocalDate },
): PriceItem | null {
  const valid = items.filter(
    (i) =>
      i.product === q.product &&
      i.ageBracketId === q.ageBracketId &&
      compareDates(i.validFrom, q.on) <= 0 &&
      (i.validTo === null || compareDates(q.on, i.validTo) <= 0),
  );
  const candidates: Array<[string | null, Sex]> = [
    [q.breedId, q.sex],
    [q.breedId, 'MIXED'],
    [null, q.sex],
    [null, 'MIXED'],
  ];
  for (const [breed, sex] of candidates) {
    const found = valid
      .filter((i) => i.breedId === breed && i.sex === sex)
      .sort((a, b) => compareDates(b.validFrom, a.validFrom))[0];
    if (found) return found;
  }
  return null;
}

export interface AvailabilityLine {
  certain: number;
  forecast: number;
  reserved: number;
  available: number;
  /** Une partie du disponible vient d'une prévision. */
  includesForecast: boolean;
}

/** R-V-3 / R-V-4 : disponible = certain + prévu − réservé (jamais négatif). */
export function availability(certain: number, forecast: number, reserved: number): AvailabilityLine {
  const available = Math.max(0, certain + forecast - reserved);
  return {
    certain,
    forecast,
    reserved,
    available,
    includesForecast: forecast > 0 && available > Math.max(0, certain - reserved),
  };
}

/** Poussins attendus d'un chargement (prévision) : arrondi vers le bas. */
export function expectedChicks(present: number, fertilityRate: number, hatchRate: number, candled: boolean): number {
  const f = candled ? 1 : fertilityRate;
  return Math.floor(present * f * hatchRate);
}

export type OrderStatus =
  | 'DRAFT'
  | 'RESERVED'
  | 'CONFIRMED'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'CANCELLED';

/** R-V-6 : statut d'une commande selon les quantités livrées. */
export function orderStatusFromDeliveries(
  lines: readonly { ordered: number; delivered: number }[],
  current: OrderStatus,
): OrderStatus {
  if (current === 'CANCELLED' || current === 'DRAFT') return current;
  const delivered = lines.reduce((a, l) => a + l.delivered, 0);
  if (delivered === 0) return current;
  return lines.every((l) => l.delivered >= l.ordered) ? 'DELIVERED' : 'PARTIALLY_DELIVERED';
}

/** R-V-9 : solde client = livré valorisé − payé (négatif = avance). */
export function customerBalance(deliveredMinor: number, paidMinor: number): number {
  return deliveredMinor - paidMinor;
}

/** R-V-8 : service des réservations par ordre de commande quand l'éclosion est inférieure. */
export function serveReservations<T extends { orderedAt: string; quantity: number }>(
  reservations: readonly T[],
  actual: number,
): { served: Array<T & { served: number }>; shortage: number } {
  let rest = actual;
  const served = [...reservations]
    .sort((a, b) => a.orderedAt.localeCompare(b.orderedAt))
    .map((r) => {
      const s = Math.min(r.quantity, rest);
      rest -= s;
      return { ...r, served: s };
    });
  const wanted = reservations.reduce((a, r) => a + r.quantity, 0);
  return { served, shortage: Math.max(0, wanted - actual) };
}
