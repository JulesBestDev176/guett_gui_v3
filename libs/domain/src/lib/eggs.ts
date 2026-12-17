import { addDays, compareDates, diffDays, type LocalDate } from './time';
import type { EggSettings } from './settings';
import { assertNonNegativeInt, sum } from './quantity';

export type EggFertility = 'FERTILE_EXPECTED' | 'NON_FERTILE';
export type EggFreshness = 'FRESH' | 'SOON' | 'EXPIRED';
export type EggProduct = 'HATCHING_EGG' | 'TABLE_EGG';

/** R-P-1 : aptes = collectés − défauts, jamais négatif. */
export function usableEggs(collected: number, defects: readonly number[]): number {
  assertNonNegativeInt(collected, 'œufs collectés');
  defects.forEach((d) => assertNonNegativeInt(d, 'œufs abîmés'));
  const usable = collected - sum(defects);
  if (usable < 0) throw new RangeError('Plus d’œufs abîmés que d’œufs collectés');
  return usable;
}

/** R-P-4 : âge d'une collecte à la date D. */
export function eggAge(collectedOn: LocalDate, on: LocalDate): number {
  return diffDays(on, collectedOn);
}

/** R-P-7 : état de fraîcheur pour la couvaison. */
export function eggFreshness(ageDays: number, s: EggSettings): EggFreshness {
  if (ageDays > s.hatchingMaxAgeDays) return 'EXPIRED';
  if (ageDays >= s.expiryWarningDays) return 'SOON';
  return 'FRESH';
}

/** Jours restants avant de ne plus être bon à couver (0 = dernier jour). */
export function daysLeftToHatch(ageDays: number, s: EggSettings): number {
  return s.hatchingMaxAgeDays - ageDays;
}

/** R-P-6 : une collecte est valide pour couver si âge ≤ max. */
export function isValidForIncubation(
  collectedOn: LocalDate,
  loadOn: LocalDate,
  fertility: EggFertility,
  s: EggSettings,
): boolean {
  return fertility === 'FERTILE_EXPECTED' && eggAge(collectedOn, loadOn) <= s.hatchingMaxAgeDays;
}

/** R-P-10 : nature d'une collecte selon la présence d'un mâle actif. */
export function fertilityOf(activeMalesOnDate: number): EggFertility {
  return activeMalesOnDate > 0 ? 'FERTILE_EXPECTED' : 'NON_FERTILE';
}

/** R-P-11 : compatibilité d'une collecte avec un produit vendu. */
export function canSellAs(
  product: EggProduct,
  ageDays: number,
  fertility: EggFertility,
  s: EggSettings,
): boolean {
  if (product === 'HATCHING_EGG') {
    return fertility === 'FERTILE_EXPECTED' && ageDays <= s.hatchingMaxAgeDays;
  }
  return ageDays <= s.tableEggMaxAgeDays;
}

export interface LotPeriod {
  startDate: LocalDate;
  endDate: LocalDate;
  lotDays: number;
}

/**
 * R-P-2 : période du lot qui contient `date`. Si un lot ouvert existe et couvre
 * la date, on le garde ; sinon un nouveau lot démarre à la date de collecte.
 */
export function lotPeriodFor(
  date: LocalDate,
  lotDays: number,
  openLot?: LotPeriod | null,
): { period: LotPeriod; isNew: boolean } {
  if (lotDays < 1 || !Number.isInteger(lotDays)) throw new RangeError('Durée de lot invalide');
  if (openLot && compareDates(date, openLot.startDate) >= 0 && compareDates(date, openLot.endDate) <= 0) {
    return { period: openLot, isNew: false };
  }
  return {
    period: { startDate: date, endDate: addDays(date, lotDays - 1), lotDays },
    isNew: true,
  };
}

/** R-P-2b : un lot ouvert se termine la veille d'un changement de N. */
export function closeLotOnSettingChange(lot: LotPeriod, changedOn: LocalDate): LotPeriod {
  const lastDay = addDays(changedOn, -1);
  if (compareDates(lastDay, lot.endDate) >= 0) return lot;
  if (compareDates(lastDay, lot.startDate) < 0) return { ...lot, endDate: lot.startDate };
  return { ...lot, endDate: lastDay };
}

/** R-P-3 : code d'un lot d'œufs. Format compact : LP{race}{n}. */
export function eggLotCode(breedCode: string, seq: number): string {
  return `LP${breedCode}${seq}`;
}

/** Code d'un lot d'éclosion/croissance. Format compact : LE{race}{n}. */
export function rearingLotCode(breedCode: string, seq: number): string {
  return `LE${breedCode}${seq}`;
}

/** Extrait le numéro de séquence d'un code de lot (LP…, LE…, ou ancien L-…-nnn). */
export function lotSeqNumber(code: string): number {
  const m = code.match(/(\d+)$/);
  return m ? Number(m[1]) : 0;
}

export interface StockCollection {
  id: string;
  collectedOn: LocalDate;
  available: number;
  fertility: EggFertility;
}

export interface Allocation {
  collectionId: string;
  quantity: number;
  ageDays: number;
}

/** R-P-8 / R-V-12 : proposition FIFO parmi les collectes compatibles. */
export function proposeFifo(
  collections: readonly StockCollection[],
  wanted: number,
  on: LocalDate,
  accept: (c: StockCollection, ageDays: number) => boolean,
): { allocations: Allocation[]; missing: number } {
  assertNonNegativeInt(wanted, 'quantité demandée');
  const sorted = [...collections].sort((a, b) => compareDates(a.collectedOn, b.collectedOn));
  const allocations: Allocation[] = [];
  let rest = wanted;
  for (const c of sorted) {
    if (rest === 0) break;
    const age = eggAge(c.collectedOn, on);
    if (c.available <= 0 || !accept(c, age)) continue;
    const q = Math.min(c.available, rest);
    allocations.push({ collectionId: c.id, quantity: q, ageDays: age });
    rest -= q;
  }
  return { allocations, missing: rest };
}
