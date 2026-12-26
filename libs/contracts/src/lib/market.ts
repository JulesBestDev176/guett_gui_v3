import { z } from 'zod';
import { amountMinor, shortText, uuid, type Page, type WithMeta } from './common';
import type { CurrencyInfo } from './farm';

/** Palette et dessins des catégories : des codes, l'écran choisit les teintes et les tracés. */
export const MARKET_COLORS = ['lemon', 'sun', 'coral', 'sky', 'rose', 'mint', 'sand'] as const;
export type MarketColor = (typeof MARKET_COLORS)[number];
export const MARKET_ARTS = ['rooster', 'hen', 'chick', 'guineafowl', 'sheep', 'ram', 'goat', 'cow', 'rabbit', 'feed', 'basket', 'feeder', 'drinker', 'incubator'] as const;
export type MarketArt = (typeof MARKET_ARTS)[number];
export const AD_SORTS = ['recent', 'popular', 'price-asc', 'price-desc'] as const;
export type AdSort = (typeof AD_SORTS)[number];
export const AD_STATES = ['WAITING', 'REFUSED', 'ONLINE', 'ENDED', 'SOLD', 'WITHDRAWN', 'BLOCKED'] as const;
export type AdStateCode = (typeof AD_STATES)[number];
export const AD_REPORT_REASONS = ['SCAM', 'UNAVAILABLE', 'WRONG', 'FORBIDDEN', 'OTHER'] as const;
export type AdReportReason = (typeof AD_REPORT_REASONS)[number];

const phoneInput = z.string().trim().min(6).max(30);
const phoneCode = z.string().regex(/^\d{6}$/, 'Six chiffres');
const reason = z.string().trim().min(3).max(300);
const months = z.number().int().min(1).max(24);

// ---- Compte de l'administration ----

/** Mot de passe oublié avec un téléphone : un code envoyé par WhatsApp (R-PA-1). */
export const phoneCodeInput = z.object({ phone: phoneInput, purpose: z.literal('RESET') }).strict();
export type PhoneCodeInput = z.infer<typeof phoneCodeInput>;
export interface PhoneCodeSent {
  sent: true;
  expiresInMinutes: number;
  resendInSeconds: number;
}
export const phoneResetInput = z.object({ phone: phoneInput, code: phoneCode, password: z.string().min(8).max(200) }).strict();
export type PhoneResetInput = z.infer<typeof phoneResetInput>;

export interface MarketSession {
  user: { id: string; fullName: string };
  admin: boolean;
}

// ---- Public ----

export interface MarketCategory {
  code: string;
  label: string;
  /** Nom en arabe ; vide, le site arabe montre `label`. */
  labelAr: string;
  color: MarketColor;
  art: MarketArt;
}

export interface AdOffer {
  months: number;
  discountPercent: number;
  amountMinor: number;
}

export interface MarketConfig {
  /** WhatsApp est branché : un mot de passe oublié peut passer par un code. */
  phoneCodes: boolean;
  country: { code: string; name: string; phonePrefix: string; phoneExample: string; locale: string; timezone: string };
  currency: CurrencyInfo;
  regions: string[];
  /** `ads` : annonces en ligne dans la catégorie. */
  categories: Array<MarketCategory & { ads: number }>;
  offers: AdOffer[];
  photosMax: number;
}

export interface AdCard {
  id: string;
  title: string;
  priceMinor: number;
  categoryCode: string;
  color: MarketColor;
  art: MarketArt;
  region: string;
  city: string;
  photos: string[];
  sold: boolean;
}

export interface AdPage {
  items: AdCard[];
  total: number;
  page: number;
  pageSize: number;
}

/** Le numéro n'y est pas : il se demande à part (R-PA-6). */
export interface AdPublic extends AdCard {
  /** Prénom et nom du vendeur ; vide sur une ancienne annonce (R-PA-15). */
  seller: string;
  about: string;
  publishedAt: string;
  sameSeller: AdCard[];
  similar: AdCard[];
}

export interface AdContact {
  phone: string;
}

export const adReportInput = z.object({ reason: z.enum(AD_REPORT_REASONS), body: z.string().trim().max(1000).default('') }).strict();
export type AdReportInput = z.input<typeof adReportInput>;
export type AdReportData = z.output<typeof adReportInput>;

export const contactInput = z.object({ name: shortText, phone: phoneInput, subject: shortText, body: z.string().trim().min(1).max(2000) }).strict();
export type ContactInput = z.infer<typeof contactInput>;

// ---- Annonceur, sans compte ----

export const adCodeInput = z.object({ phone: phoneInput }).strict();
export type AdCodeInput = z.infer<typeof adCodeInput>;
export const adAccessInput = z.object({ phone: phoneInput, code: phoneCode }).strict();
export type AdAccessInput = z.infer<typeof adAccessInput>;

/** Droit de publier et de gérer les annonces d'un numéro. */
export interface AdAccess {
  token: string;
  phone: string;
  /** Faux quand WhatsApp est en panne : publier reste possible, gérer non (R-PA-1). */
  verified: boolean;
  expiresAt: string;
}
/** Code envoyé, ou accès sans code si WhatsApp ne répond pas. */
export type AdCodeSent = PhoneCodeSent | { sent: false; access: AdAccess };

/** Photo déjà réduite par l'appareil, en base64. */
export const photoInput = z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(16).max(900_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }).strict();
export type PhotoInput = z.infer<typeof photoInput>;

const personName = z.string().trim().min(2).max(60);
const adFields = {
  firstName: personName,
  lastName: personName,
  title: z.string().trim().min(3).max(80),
  about: z.string().trim().max(1000),
  categoryCode: z.string().min(1).max(40),
  priceMinor: amountMinor.max(2_000_000_000),
  region: shortText,
  city: shortText,
  photos: z.array(uuid).max(20).refine((l) => new Set(l).size === l.length, 'Photo en double'),
};
/** `expectedAmountMinor` : montant vu par la personne ; un tarif changé entre-temps fait refuser l'envoi (R-PA-2). */
const adTerm = { months, expectedAmountMinor: amountMinor };
export const adInput = z.object({ ...adFields, ...adTerm, acceptTerms: z.literal(true) }).strict();
export type AdInput = z.infer<typeof adInput>;
export const updateAdInput = z.object(adFields).partial().strict();
export type UpdateAdInput = z.infer<typeof updateAdInput>;
export const extendAdInput = z.object(adTerm).strict();
export type ExtendAdInput = z.infer<typeof extendAdInput>;
export const adDecisionInput = z.object({ decision: z.enum(['OPEN', 'SOLD', 'WITHDRAWN']) }).strict();
export type AdDecisionInput = z.infer<typeof adDecisionInput>;

export interface MyAd extends AdCard, WithMeta {
  /** Référence à écrire avec le paiement. */
  number: number;
  firstName: string;
  lastName: string;
  about: string;
  state: AdStateCode;
  endsOn: string | null;
  /** Jours restants, aujourd'hui non compté ; `null` hors ligne. */
  daysLeft: number | null;
  views: number;
  contacts: number;
  /** Paiement attendu : première publication ou prolongation. */
  pending: { months: number; amountMinor: number } | null;
  /** Motif d'un refus ou d'un retrait par l'administration. */
  reason: string | null;
}

/** Où et comment payer, tel que réglé par l'administration. */
export interface AdPaymentGuide {
  phone: string | null;
  /** Lien de paiement marchand ; vide s'il n'y en a pas. */
  link: string;
  info: string;
  contactPhone: string | null;
}

export interface MyAdsPage {
  phone: string;
  guide: AdPaymentGuide;
  ads: MyAd[];
}
export interface MyAdResult {
  ad: MyAd;
  guide: AdPaymentGuide;
}

// ---- Administration ----

export interface AdHistoryEntry {
  action: string;
  at: string;
  by: string;
  detail: string | null;
}

export interface AdminAd extends MyAd {
  phone: string;
  phoneVerified: boolean;
  phoneBlocked: boolean;
  reports: number;
  history: AdHistoryEntry[];
}

export interface AdminAdPayment {
  id: string;
  months: number;
  amountMinor: number;
  createdAt: string;
  extension: boolean;
  ad: AdminAd;
}

export interface AdminReport {
  id: string;
  reason: AdReportReason;
  body: string;
  createdAt: string;
  handled: boolean;
  ad: { id: string; number: number; title: string; phone: string; state: AdStateCode };
}

export interface AdminMessage {
  id: string;
  name: string;
  phone: string;
  subject: string;
  body: string;
  createdAt: string;
  handled: boolean;
}

export interface BlockedPhoneRow {
  phone: string;
  reason: string;
  blockedAt: string;
  by: string;
}

export type StatsPeriod = 'week' | 'month' | 'year';
export const AD_METRICS = ['cashed', 'ads', 'sellers', 'views', 'contacts'] as const;
/** `cashed` : argent confirmé, en plus petite unité ; `ads` : annonces déposées ; `sellers` : numéros qui publient pour la première fois. */
export type AdMetric = (typeof AD_METRICS)[number];

export interface AdminSeller {
  /** Nom écrit sur sa dernière annonce, vide sur les anciennes. */
  name: string;
  phone: string;
  city: string;
  region: string;
  ads: number;
  online: number;
  paidMinor: number;
  views: number;
  contacts: number;
  firstAt: string;
  lastAt: string;
  blocked: boolean;
}

export type AdPaymentDecision = 'CONFIRMED' | 'REFUSED' | 'CANCELLED';
export interface AdPaymentRecord {
  id: string;
  adNumber: number;
  title: string;
  phone: string;
  months: number;
  amountMinor: number;
  status: AdPaymentDecision;
  reason: string | null;
  decidedAt: string;
  /** Absent : fait par le site ou par le vendeur. */
  by: string | null;
}
export interface AdPaymentHistory extends Page<AdPaymentRecord> {
  /** Somme confirmée parmi les paiements trouvés. */
  cashedMinor: number;
}

export interface AdminMarketOverview {
  payments: number;
  online: number;
  reports: number;
  messages: number;
  /** Somme des paiements qui attendent une décision. */
  pendingMinor: number;
  /** En ligne, mais finies dans les sept jours. */
  endingSoon: number;
  /** Messages WhatsApp qui n'ont pas pu partir ces sept derniers jours. */
  failedMessages: number;
  period: StatsPeriod;
  /** Chaque chiffre de la période, et le même sur la période d'avant. */
  totals: Record<AdMetric, { now: number; before: number }>;
  /** Un point par jour, ou par mois sur un an. */
  points: Array<{ at: string } & Record<AdMetric, number>>;
  categories: Array<{ code: string; label: string; labelAr: string; online: number } & Record<Exclude<AdMetric, 'sellers'>, number>>;
  /** Annonces en ligne par région, la plus fournie d'abord. */
  regions: Array<{ region: string; online: number }>;
  states: Array<{ state: AdStateCode; count: number }>;
  /** Annonces en ligne les plus vues. */
  top: Array<{ id: string; number: number; title: string; views: number; contacts: number }>;
  activity: Array<AdHistoryEntry & { number: number; title: string }>;
  /** Publier est gratuit en ce moment. */
  free: boolean;
  /** L'administration a dit où payer, ou rien n'est à payer. */
  paymentReady: boolean;
}

export const confirmAdPaymentInput = z.object({ phoneChecked: z.boolean().default(false) }).strict();
export type ConfirmAdPaymentInput = z.input<typeof confirmAdPaymentInput>;
export const refuseAdPaymentInput = z.object({ reason }).strict();
export type RefuseAdPaymentInput = z.infer<typeof refuseAdPaymentInput>;
export const blockAdInput = z.discriminatedUnion('blocked', [z.object({ blocked: z.literal(true), reason }).strict(), z.object({ blocked: z.literal(false) }).strict()]);
export type BlockAdInput = z.infer<typeof blockAdInput>;
export const blockPhoneInput = z.object({ phone: phoneInput, reason }).strict();
export type BlockPhoneInput = z.infer<typeof blockPhoneInput>;
export const unblockPhoneInput = z.object({ phone: phoneInput }).strict();
export type UnblockPhoneInput = z.infer<typeof unblockPhoneInput>;

export const adDuration = z.object({ months, discountPercent: z.number().int().min(0).max(90) }).strict();
export type AdDuration = z.infer<typeof adDuration>;
export const adSettingsInput = z.object({
  /** Éteint : publier est gratuit, pour la plus courte durée. */
  paid: z.boolean(),
  monthlyMinor: amountMinor.max(100_000_000),
  durations: z.array(adDuration).min(1).max(8).refine((l) => new Set(l.map((d) => d.months)).size === l.length, 'Durée en double'),
  /** Vide : aucun numéro. */
  paymentPhone: z.string().trim().max(30),
  paymentInfo: z.string().trim().max(600),
  paymentLink: z.union([z.literal(''), z.string().trim().max(300).regex(/^https:\/\/[^\s]+$/, 'Lien de paiement')]),
  contactPhone: z.string().trim().max(30),
  photosMax: z.number().int().min(1).max(10),
  reminderDays: z.number().int().min(1).max(15),
  soldDays: z.number().int().min(0).max(30),
  siteUrl: z.union([z.literal(''), z.string().trim().max(200).regex(/^https?:\/\/[^\s?#]+$/, 'Adresse du site')]),
}).strict();
export type AdSettingsInput = z.infer<typeof adSettingsInput>;

export interface AdSettingsView extends Omit<AdSettingsInput, 'paymentPhone' | 'contactPhone'>, WithMeta {
  paymentPhone: string | null;
  contactPhone: string | null;
}
export interface AdminCategory extends MarketCategory {
  active: boolean;
  online: number;
  total: number;
}
export const categoryInput = z.object({ code: z.string().max(40).optional(), label: z.string().trim().min(2).max(30), labelAr: z.string().trim().max(30), color: z.enum(MARKET_COLORS), art: z.enum(MARKET_ARTS), active: z.boolean() }).strict();
export type CategoryInput = z.infer<typeof categoryInput>;
/** Tous les codes, dans l'ordre voulu sur le site. */
export const categoryOrderInput = z.object({ codes: z.array(z.string().max(40)).min(1).max(200) }).strict();
export type CategoryOrderInput = z.infer<typeof categoryOrderInput>;
