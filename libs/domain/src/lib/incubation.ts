import { addDays, diffDays, type LocalDate } from './time';
import type { BreedIncubationParams } from './settings';
import { assertNonNegativeInt, sum } from './quantity';

export interface BatchCalendar {
  loadedOn: LocalDate;
  candlingOn: LocalDate;
  hatchStartOn: LocalDate;
  transferOn: LocalDate;
  closeOn: LocalDate;
  turningStopOn: LocalDate;
}

/** R-I-4 / R-I-5 : échéances d'un chargement à partir des paramètres copiés. */
export function batchCalendar(loadedOn: LocalDate, p: BreedIncubationParams): BatchCalendar {
  return {
    loadedOn,
    candlingOn: addDays(loadedOn, p.candlingDay),
    hatchStartOn: addDays(loadedOn, p.hatchStartDay),
    transferOn: addDays(loadedOn, p.hatchStartDay + Math.ceil(p.restHours / 24)),
    closeOn: addDays(loadedOn, p.closeDay),
    turningStopOn: addDays(loadedOn, p.turningStopDay),
  };
}

/** Jour d'incubation (J0 = jour du chargement). */
export function incubationDay(loadedOn: LocalDate, on: LocalDate): number {
  return diffDays(on, loadedOn);
}

export interface BatchCounts {
  loaded: number;
  removed: number;
  hatched: number;
  transferred: number;
}

/** Œufs encore en couveuse pour un chargement. */
export function eggsPresent(c: BatchCounts): number {
  return c.loaded - c.removed - c.hatched;
}

/** R-I-1 : occupation = Σ (chargés − retirés − éclos sortis). */
export function occupancy(batches: readonly BatchCounts[]): number {
  return sum(batches.map((b) => b.loaded - b.removed - b.transferred));
}

export type LoadRefusal = 'CAPACITY_EXCEEDED' | 'INCUBATOR_NOT_ACTIVE' | 'EMPTY_LOAD';

/** R-I-2 / R-I-3 : contrôle d'un chargement. */
export function checkLoad(input: {
  capacity: number;
  occupied: number;
  quantity: number;
  incubatorActive: boolean;
  adminOverride?: boolean;
}): LoadRefusal | null {
  if (!input.incubatorActive) return 'INCUBATOR_NOT_ACTIVE';
  if (input.quantity <= 0) return 'EMPTY_LOAD';
  if (input.occupied + input.quantity > input.capacity && !input.adminOverride) {
    return 'CAPACITY_EXCEEDED';
  }
  return null;
}

export function freePlaces(capacity: number, occupied: number): number {
  return Math.max(0, capacity - occupied);
}

export interface CandlingInput {
  examined: number;
  fertile: number;
  clear: number;
  dead: number;
  doubtful: number;
}

export type CandlingError = 'SUM_MISMATCH' | 'EXAMINED_GT_PRESENT';

/** R-E-1 : contrôle du mirage. */
export function checkCandling(c: CandlingInput, present: number): CandlingError | null {
  [c.examined, c.fertile, c.clear, c.dead, c.doubtful].forEach((v) => assertNonNegativeInt(v));
  if (c.fertile + c.clear + c.dead + c.doubtful !== c.examined) return 'SUM_MISMATCH';
  if (c.examined > present) return 'EXAMINED_GT_PRESENT';
  return null;
}

/** Places libérées par un mirage (clairs + morts retirés). */
export function placesFreedByCandling(c: CandlingInput): number {
  return c.clear + c.dead;
}

/** R-E-3 : Σ retraits + Σ éclos ≤ chargés. */
export function canRemove(c: BatchCounts, quantity: number): boolean {
  return quantity > 0 && c.removed + c.hatched + quantity <= c.loaded;
}

/** R-E-5 */
export function checkHatch(h: { alive: number; weak: number; deadAtHatch: number; hatched: number }): boolean {
  return h.alive + h.weak + h.deadAtHatch === h.hatched;
}

/** R-E-6 : la clôture répartit tous les restants ; invariant chargés = retirés + éclos. */
export function checkClose(c: BatchCounts, remainingAssigned: number): boolean {
  return c.removed + c.hatched + remainingAssigned === c.loaded;
}

/** R-I-11 : retournements prévus d'un jour pour une couveuse manuelle. */
export function turningSlots(timesPerDay: number, firstHour = 8, lastHour = 18): string[] {
  if (timesPerDay <= 0) return [];
  if (timesPerDay === 1) return [`${String(firstHour).padStart(2, '0')}:00`];
  const step = (lastHour - firstHour) / (timesPerDay - 1);
  return Array.from({ length: timesPerDay }, (_, i) => {
    const h = Math.round(firstHour + i * step);
    return `${String(h).padStart(2, '0')}:00`;
  });
}

export function needsTurning(day: number, p: BreedIncubationParams): boolean {
  return day >= 0 && day < p.turningStopDay;
}
