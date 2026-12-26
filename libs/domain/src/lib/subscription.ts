import { roundMoney } from './money';
import { addDays, compareDates, diffDays, type LocalDate } from './time';

/** Abonnement d'un élevage : essai, payé, ou offert sans date de fin (ADR 0014). */
export type SubscriptionKind = 'TRIAL' | 'PAID' | 'FREE';
export type SubscriptionState = 'TRIAL' | 'ACTIVE' | 'GRACE' | 'EXPIRED' | 'FREE' | 'SUSPENDED';

export interface SubscriptionTerms {
  kind: SubscriptionKind;
  /** Dernier jour compris ; null = sans fin. */
  endsOn: LocalDate | null;
  suspended: boolean;
}

export interface SubscriptionPolicy {
  graceDays: number;
  reminderDays: number;
}

export interface SubscriptionStatus {
  state: SubscriptionState;
  /** Saisies permises ; la consultation l'est toujours (R-AB-2). */
  writable: boolean;
  /** Jours restants, aujourd'hui non compté ; négatif après la fin. */
  daysLeft: number | null;
  /** Premier jour où les saisies sont bloquées. */
  locksOn: LocalDate | null;
  /** Vrai quand un rappel est utile (derniers jours ou délai en cours). */
  remind: boolean;
}

/** État du jour, déduit des dates : aucune tâche planifiée n'est nécessaire (R-AB-1, R-AB-2). */
export function subscriptionStatus(terms: SubscriptionTerms, today: LocalDate, policy: SubscriptionPolicy): SubscriptionStatus {
  if (terms.kind === 'FREE' || !terms.endsOn) {
    const state = terms.suspended ? 'SUSPENDED' : 'FREE';
    return { state, writable: !terms.suspended, daysLeft: null, locksOn: null, remind: false };
  }
  const daysLeft = diffDays(terms.endsOn, today);
  const locksOn = addDays(terms.endsOn, policy.graceDays + 1);
  if (terms.suspended) return { state: 'SUSPENDED', writable: false, daysLeft, locksOn, remind: false };
  if (daysLeft >= 0) return { state: terms.kind === 'TRIAL' ? 'TRIAL' : 'ACTIVE', writable: true, daysLeft, locksOn, remind: daysLeft < policy.reminderDays };
  if (compareDates(today, locksOn) < 0) return { state: 'GRACE', writable: true, daysLeft, locksOn, remind: true };
  return { state: 'EXPIRED', writable: false, daysLeft, locksOn, remind: true };
}

/** Même jour, `months` mois plus tard ; le 31 devient le dernier jour d'un mois court. */
export function addMonths(date: LocalDate, months: number): LocalDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  const day = Math.min(d, last.getUTCDate());
  return `${last.toISOString().slice(0, 8)}${String(day).padStart(2, '0')}`;
}

/**
 * Période d'un renouvellement (R-AB-3) : à la suite de la période en cours, délai compris,
 * pour ne perdre aucun jour payé ; à partir d'aujourd'hui si les saisies étaient déjà bloquées.
 */
export function renewalPeriod(terms: SubscriptionTerms, today: LocalDate, months: number, policy: SubscriptionPolicy): { startsOn: LocalDate; endsOn: LocalDate } {
  const { locksOn } = subscriptionStatus(terms, today, policy);
  const startsOn = terms.endsOn && locksOn && compareDates(today, locksOn) < 0 ? addDays(terms.endsOn, 1) : today;
  return { startsOn, endsOn: addDays(addMonths(startsOn, months), -1) };
}

export interface SubscriptionTariff {
  baseMinor: number;
  perSeatMinor: number;
}

/** (base + prix par collaborateur × places) × mois − remise de durée (R-AB-4). */
export function subscriptionPrice(tariff: SubscriptionTariff, seats: number, months: number, discountPercent: number): number {
  return roundMoney(((tariff.baseMinor + tariff.perSeatMinor * seats) * months * (100 - discountPercent)) / 100);
}

/** Montant proposé pour des places ajoutées en cours de période : mois de 30 jours, au prorata. */
export function addedSeatsPrice(tariff: SubscriptionTariff, addedSeats: number, daysLeft: number): number {
  return roundMoney((tariff.perSeatMinor * Math.max(0, addedSeats) * Math.max(0, daysLeft)) / 30);
}
