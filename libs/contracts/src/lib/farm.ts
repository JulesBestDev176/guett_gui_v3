import { z } from 'zod';
import { localDate, nonNegInt, phoneE164, posInt, shortText, type ActorRef, type Role, type WithMeta } from './common';

export interface CurrencyInfo {
  code: string;
  minorUnits: number;
  displaySymbol: string;
}

export interface PaymentMethod {
  id: string;
  code: string;
  label: string;
  requiresReference: boolean;
  active: boolean;
}

export interface CustomerChannel {
  id: string;
  code: string;
  label: string;
  active: boolean;
}

export type OriginPreference = 'PURCHASE' | 'IN_HOUSE' | 'BOTH';

export interface FarmSettings {
  eggLotDays: number;
  hatchingMaxAgeDays: number;
  expiryWarningDays: number;
  tableEggMaxAgeDays: number;
  /** Borne basse du ratio idéal : en dessous = trop de coqs. */
  femalesPerMaleTarget: number;
  /** Borne haute du ratio idéal : au-dessus = pas assez de coqs. */
  femalesPerMaleMax: number;
  maleOriginPreference: OriginPreference;
  femaleOriginPreference: OriginPreference;
  traySize: number;
  /** Plan de vaccination des poussins (données de l'éleveur, jamais en dur). */
  vaccinationPlan?: VaccinationStep[];
  /** R-S-5 : mortalité du jour d'un lot (% de l'effectif du matin) au-delà de laquelle on alerte. */
  dailyMortalityAlertPercent: number;
  /** Âge minimal d'un lot (jours) avant d'afficher un taux de mortalité (sinon « trop tôt »). */
  mortalityMinAgeDays: number;
  /** Hypothèses de prévision tant que l'historique manque (marquées DEFAULT_ASSUMPTION), en %. */
  defaultFertilityPercent: number;
  defaultHatchPercent: number;
  /** Taux d'occupation visé des couveuses pour le diagnostic de capacité, en %. */
  incubatorUtilisationPercent: number;
}

export interface VaccinationStep {
  vaccine: string;
  ageDays: number;
}

export interface Farm extends WithMeta {
  id: string;
  name: string;
  countryCode: string;
  currency: CurrencyInfo;
  locale: string;
  timezone: string;
  defaultLanguage: string;
  currencyLocked: boolean;
  settings: FarmSettings;
}

export interface Me {
  user: { id: string; fullName: string; email: string | null; phone: string | null; language: string | null };
  farm: Farm;
  role: Role;
  today: string;
  /** Assistant allumé sur ce serveur (`ASSISTANT_ENABLED`) : sinon, ni bouton, ni page, ni voix. */
  assistant: boolean;
}

export interface Member extends WithMeta {
  id: string;
  userId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: Role;
  status: 'ACTIVE' | 'DISABLED';
  lastSeenAt: string | null;
}

export interface Invitation extends WithMeta {
  id: string;
  role: Role;
  link: string | null;
  emailStatus: 'NOT_REQUESTED' | 'PENDING' | 'SENT' | 'FAILED';
  expiresAt: string;
  usedAt: string | null;
  usedBy: ActorRef | null;
}

export interface CountryProfile {
  countryCode: string;
  name: string;
  currency: CurrencyInfo;
  locale: string;
  timezone: string;
  language: string;
  phoneExample: string;
}

export const registerInput = z.object({
  farmName: shortText,
  fullName: shortText,
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(8).max(200),
  countryCode: z.string().length(2),
  acceptTerms: z.literal(true),
}).strict();
export type RegisterInput = z.infer<typeof registerInput>;

export const loginInput = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(200),
}).strict();
export type LoginInput = z.infer<typeof loginInput>;

export const forgotPasswordInput = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
}).strict();
export type ForgotPasswordInput = z.infer<typeof forgotPasswordInput>;

export const forgotPasswordResponse = z.object({ sent: z.literal(true) }).strict();
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponse>;

export const resetPasswordInput = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8).max(200),
}).strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordInput>;

export const resetPasswordResponse = z.object({ reset: z.literal(true) }).strict();
export type ResetPasswordResponse = z.infer<typeof resetPasswordResponse>;

export const acceptInvitationInput = z.object({
  token: z.string().min(10).max(200),
  fullName: shortText,
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(8).max(200),
}).strict();
export type AcceptInvitationInput = z.infer<typeof acceptInvitationInput>;

export const updateFarmInput = z.object({
  name: shortText.optional(),
  locale: z.string().min(2).max(20).optional(),
  timezone: z.string().min(3).max(60).optional(),
  currencyCode: z.string().length(3).optional(),
  settings: z.object({
    eggLotDays: posInt.max(31),
    hatchingMaxAgeDays: posInt.max(30),
    expiryWarningDays: nonNegInt.max(30),
    tableEggMaxAgeDays: posInt.max(60),
    femalesPerMaleTarget: posInt.max(30),
    femalesPerMaleMax: posInt.max(30),
    maleOriginPreference: z.enum(['PURCHASE', 'IN_HOUSE', 'BOTH']),
    femaleOriginPreference: z.enum(['PURCHASE', 'IN_HOUSE', 'BOTH']),
    traySize: posInt.max(100),
    dailyMortalityAlertPercent: z.number().min(0.1).max(100),
    mortalityMinAgeDays: nonNegInt.max(365),
    defaultFertilityPercent: z.number().int().min(1).max(100),
    defaultHatchPercent: z.number().int().min(1).max(100),
    incubatorUtilisationPercent: z.number().int().min(10).max(100),
    vaccinationPlan: z.array(z.object({ vaccine: z.string().trim().min(1).max(80), ageDays: z.number().int().min(0).max(365) }).strict()).max(20),
  }).partial().optional(),
  settingsEffectiveFrom: localDate.optional(),
}).strict();
export type UpdateFarmInput = z.infer<typeof updateFarmInput>;

export const inviteInput = z.object({
  role: z.enum(['ADMIN', 'MANAGER', 'VIEWER']),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()).optional(),
}).strict();
export type InviteInput = z.infer<typeof inviteInput>;

export const changeRoleInput = z.object({ role: z.enum(['ADMIN', 'MANAGER', 'VIEWER']) }).strict();
export type ChangeRoleInput = z.infer<typeof changeRoleInput>;

export const phoneInput = phoneE164;
