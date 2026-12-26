import { roundMoney } from './money';
import { addMonths } from './subscription';
import { addDays, compareDates, type LocalDate } from './time';

/** Nom public du site d'annonces, en tête de ses messages WhatsApp. L'application de gestion garde le sien. */
export const MARKET_NAME = 'Daaral Bi';

/** Langues du site d'annonces ; la première sert quand rien n'est choisi. */
export const MARKET_LANGUAGES = ['fr', 'ar'] as const;
export type MarketLanguage = (typeof MARKET_LANGUAGES)[number];
export const marketLanguage = (asked: unknown): MarketLanguage => MARKET_LANGUAGES.find((l) => l === asked) ?? MARKET_LANGUAGES[0];
/** Nom du site dans chaque langue. */
export const MARKET_NAMES: Record<MarketLanguage, string> = { fr: MARKET_NAME, ar: 'دارال بي' };
/** Locale des dates, en chiffres 0-9 dans toutes les langues ; sans choix, celle du pays. */
export const dateLocale = (language: MarketLanguage, countryLocale: string): string => (language === 'ar' ? 'ar-u-nu-latn' : countryLocale);

/** Site d'annonces (ADR 0016) : règles pures, sans base ni horloge. */
export type AdDecision = 'OPEN' | 'SOLD' | 'WITHDRAWN' | 'BLOCKED';
export type AdPaymentState = 'PENDING' | 'CONFIRMED' | 'REFUSED' | 'CANCELLED';
export type AdState = 'WAITING' | 'REFUSED' | 'ONLINE' | 'ENDED' | 'SOLD' | 'WITHDRAWN' | 'BLOCKED';

export interface AdTerms {
  /** Dernier choix de l'annonceur ou de l'administration. */
  decision: AdDecision;
  /** Dernier jour en ligne, compris ; null tant qu'aucun paiement n'est confirmé. */
  endsOn: LocalDate | null;
  /** État du paiement le plus récent. */
  lastPayment: AdPaymentState | null;
}

/** R-PA-4 : l'état du jour vient des dates ; rien n'est à éteindre la nuit de la fin. */
export function adState(ad: AdTerms, today: LocalDate): AdState {
  if (ad.decision !== 'OPEN') return ad.decision;
  if (ad.endsOn && compareDates(today, ad.endsOn) <= 0) return 'ONLINE';
  if (ad.lastPayment === 'PENDING') return 'WAITING';
  return ad.lastPayment === 'REFUSED' ? 'REFUSED' : 'ENDED';
}

/** R-PA-2 : prix d'un mois × nombre de mois − remise de la durée. */
export function adPrice(monthlyMinor: number, months: number, discountPercent: number): number {
  return roundMoney((monthlyMinor * months * (100 - discountPercent)) / 100);
}

/** R-PA-3 : la durée commence le jour de la confirmation, ou à la suite des jours déjà payés. */
export function adPeriod(endsOn: LocalDate | null, today: LocalDate, months: number): { startsOn: LocalDate; endsOn: LocalDate } {
  const startsOn = endsOn && compareDates(today, endsOn) <= 0 ? addDays(endsOn, 1) : today;
  return { startsOn, endsOn: addDays(addMonths(startsOn, months), -1) };
}

/** R-PA-8 : attente en minutes avant une heure décente (`HH:mm`), pour ne pas écrire en pleine nuit. */
export function minutesUntilDay(now: string, from = '09:00', to = '20:00'): number {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  if (now >= from && now < to) return 0;
  return (minutes(from) - minutes(now) + 1440) % 1440;
}

const WAVE_HOST = 'pay.wave.com';

/** Lien de paiement prêt à ouvrir ; Wave y lit le montant à payer. `amount` est en unité courante. */
export function paymentLink(link: string, amount: number): { url: string; wave: boolean } | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol !== 'https:') return null;
  const wave = url.hostname === WAVE_HOST;
  if (wave) url.searchParams.set('amount', String(amount));
  return { url: url.href, wave };
}

export const STATS_PERIODS = ['week', 'month', 'year'] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export interface StatsWindow {
  from: LocalDate;
  /** Période d'avant, de même longueur, pour comparer. */
  before: { from: LocalDate; to: LocalDate };
  /** Un point par jour (`AAAA-MM-JJ`) ou par mois (`AAAA-MM`), le dernier est en cours. */
  points: string[];
}

/** R-PA-11 : 7 ou 30 derniers jours, ou 12 derniers mois, jour en cours compris. */
export function statsWindow(today: LocalDate, period: StatsPeriod): StatsWindow {
  if (period === 'year') {
    const from = addMonths(`${today.slice(0, 7)}-01` as LocalDate, -11);
    return { from, before: { from: addMonths(from, -12), to: addMonths(today, -12) }, points: Array.from({ length: 12 }, (_, i) => addMonths(from, i).slice(0, 7)) };
  }
  const days = period === 'week' ? 7 : 30;
  const from = addDays(today, 1 - days);
  return { from, before: { from: addDays(from, -days), to: addDays(from, -1) }, points: Array.from({ length: days }, (_, i) => addDays(from, i)) };
}

/** Texte de recherche : minuscules, sans accents ni ligatures. */
export function searchable(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Code d'une catégorie ajoutée par l'administration : « Œufs à couver » → `OEUFS_A_COUVER`. */
export const categoryCode = (label: string): string => searchable(label).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
