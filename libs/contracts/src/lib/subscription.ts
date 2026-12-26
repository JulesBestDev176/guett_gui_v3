import { z } from 'zod';
import { amountMinor, localDate, posInt, type ActorRef, type Meta } from './common';
import type { CurrencyInfo } from './farm';

export type SubscriptionStateCode = 'TRIAL' | 'ACTIVE' | 'GRACE' | 'EXPIRED' | 'FREE' | 'SUSPENDED';
export type SubscriptionKindCode = 'TRIAL' | 'PAID' | 'FREE';

/** Ce qu'un élevage sait de son abonnement (R-AB-1, R-AB-2). */
export interface SubscriptionView {
  kind: SubscriptionKindCode;
  state: SubscriptionStateCode;
  writable: boolean;
  endsOn: string | null;
  locksOn: string | null;
  daysLeft: number | null;
  remind: boolean;
  /** Places comprises ; null = sans limite. */
  seats: number | null;
  seatsUsed: number;
}

export interface SubscriptionDuration {
  months: number;
  discountPercent: number;
}

export interface SubscriptionTariffView {
  currency: CurrencyInfo;
  baseMinor: number;
  perSeatMinor: number;
}

export type SubscriptionEventType = 'TRIAL_STARTED' | 'RENEWED' | 'SEATS_CHANGED' | 'OFFERED' | 'SUSPENDED' | 'RESUMED' | 'PASSWORD_LINK';

/** Une ligne d'historique : jamais effacée, une erreur s'annule avec un motif. */
export interface SubscriptionEvent {
  id: string;
  type: SubscriptionEventType;
  at: string;
  startsOn: string | null;
  endsOn: string | null;
  months: number | null;
  seats: number | null;
  amountMinor: number | null;
  computedMinor: number | null;
  currency: CurrencyInfo | null;
  methodLabel: string | null;
  reference: string | null;
  paidOn: string | null;
  note: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

/** Page « Abonnement » de l'éleveur. */
export interface FarmSubscriptionPage {
  subscription: SubscriptionView;
  tariff: SubscriptionTariffView | null;
  durations: SubscriptionDuration[];
  paymentInfo: string;
  contactPhone: string | null;
  payments: SubscriptionEvent[];
}

// ---- Plateforme : réservé à l'administrateur (ADR 0014) ----

export interface PlatformFarmRow {
  id: string;
  name: string;
  countryCode: string;
  createdAt: string;
  lastSeenAt: string | null;
  owner: { name: string; phone: string | null; email: string | null } | null;
  subscription: SubscriptionView;
}

export interface PlatformFarmPage {
  items: PlatformFarmRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformEvent extends SubscriptionEvent {
  by: ActorRef;
  cancelledBy: ActorRef | null;
  /** Seule la dernière opération en vigueur s'annule. */
  cancellable: boolean;
}

export interface PlatformMember {
  userId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: 'ADMIN' | 'MANAGER' | 'VIEWER';
  status: 'ACTIVE' | 'DISABLED';
  lastSeenAt: string | null;
}

export interface PlatformFarmDetail extends PlatformFarmRow {
  today: string;
  currency: CurrencyInfo;
  tariff: SubscriptionTariffView | null;
  durations: SubscriptionDuration[];
  graceDays: number;
  reminderDays: number;
  paymentMethods: Array<{ code: string; label: string; requiresReference: boolean }>;
  members: PlatformMember[];
  events: PlatformEvent[];
  suspendReason: string | null;
  meta: Meta;
}

export interface PlatformOverview {
  counts: Record<SubscriptionStateCode, number>;
  /** Encaissé ce mois-ci, par devise ; une devise sans encaissement n'apparaît pas. */
  revenue: Array<{ currency: CurrencyInfo; amountMinor: number; count: number }>;
  month: string;
  toRenew: PlatformFarmRow[];
}

export interface PlatformSettings {
  trialDays: number;
  graceDays: number;
  reminderDays: number;
  durations: SubscriptionDuration[];
  paymentInfo: string;
  contactPhone: string | null;
  tariffs: SubscriptionTariffView[];
  currencies: CurrencyInfo[];
  meta: Meta;
}

/** Version de l'abonnement affichée : deux opérations simultanées ne s'empilent pas (R-T-5). */
const version = posInt;
const optionalText = z.string().trim().max(500).optional();

export const renewInput = z.object({
  version,
  months: posInt.max(36),
  seats: posInt.max(500),
  amountMinor,
  methodCode: z.string().trim().min(1).max(40),
  reference: z.string().trim().max(120).optional(),
  paidOn: localDate,
  note: optionalText,
}).strict();
export type RenewInput = z.infer<typeof renewInput>;

export const changeSeatsInput = z.object({
  version,
  seats: posInt.max(500),
  amountMinor,
  methodCode: z.string().trim().min(1).max(40).optional(),
  reference: z.string().trim().max(120).optional(),
  paidOn: localDate.optional(),
  note: optionalText,
}).strict().refine((v) => v.amountMinor === 0 || (!!v.methodCode && !!v.paidOn), { message: 'Moyen et date de paiement requis', path: ['methodCode'] });
export type ChangeSeatsInput = z.infer<typeof changeSeatsInput>;

export const offerInput = z.object({ version, note: optionalText }).strict();
export type OfferInput = z.infer<typeof offerInput>;

export const subscriptionReasonInput = z.object({ version, reason: z.string().trim().min(3).max(500) }).strict();
export type SubscriptionReasonInput = z.infer<typeof subscriptionReasonInput>;

export const resumeInput = z.object({ version }).strict();
export type ResumeInput = z.infer<typeof resumeInput>;

export const platformSettingsInput = z.object({
  trialDays: posInt.max(365),
  graceDays: z.number().int().min(0).max(60),
  reminderDays: posInt.max(60),
  durations: z.array(z.object({ months: posInt.max(36), discountPercent: z.number().int().min(0).max(90) }).strict()).min(1).max(12)
    .refine((list) => new Set(list.map((d) => d.months)).size === list.length, 'Une durée est en double'),
  paymentInfo: z.string().trim().max(500),
  contactPhone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/, 'Numéro au format international').nullable(),
  tariffs: z.array(z.object({ currencyCode: z.string().length(3), baseMinor: amountMinor, perSeatMinor: amountMinor }).strict()).max(20)
    .refine((list) => new Set(list.map((t) => t.currencyCode)).size === list.length, 'Une devise est en double'),
}).strict();
export type PlatformSettingsInput = z.infer<typeof platformSettingsInput>;

