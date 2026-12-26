import { z } from 'zod';

export const uuid = z.string().uuid();
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ');
export const nonNegInt = z.number().int().min(0);
export const posInt = z.number().int().min(1);
export const amountMinor = z.number().int().min(0);
export const shortText = z.string().trim().min(1).max(120);
export const note = z.string().trim().max(1000).optional();
export const phoneE164 = z.string().regex(/^\+[1-9]\d{6,14}$/, 'Numéro au format international');

export interface ActorRef {
  id: string;
  name: string;
}

/** R-T-10 / ADR 0011 : qui a fait quoi, sur toute ressource. */
export interface Meta {
  createdAt: string;
  createdBy: ActorRef;
  updatedAt: string;
  updatedBy: ActorRef;
  version: number;
}

export interface WithMeta {
  meta: Meta;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type Role = 'ADMIN' | 'MANAGER' | 'VIEWER';

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  errors?: Array<{ path: string; message: string }>;
  incidentId?: string;
}

export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'NOT_FOUND',
  'FORBIDDEN',
  'UNAUTHENTICATED',
  'VERSION_CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'RATE_LIMITED',
  /** Service annexe injoignable (voix de l'assistant). */
  'SERVICE_UNAVAILABLE',
  'EGG_EXPIRED',
  'EGG_NOT_FERTILE',
  'BREED_MISMATCH',
  'INSUFFICIENT_AVAILABLE',
  'CAPACITY_EXCEEDED',
  'INCUBATOR_NOT_ACTIVE',
  'CANDLING_SUM_MISMATCH',
  'BATCH_CLOSED',
  'BATCH_NOT_BALANCED',
  'LAST_ADMIN',
  'INVITATION_INVALID',
  'PASSWORD_RESET_INVALID',
  'DUPLICATE_COLLECTION',
  'CURRENCY_LOCKED',
  'INBREEDING_RISK',
  /** Action impossible dans l'état actuel de la ressource (ex. confirmer une dépense annulée). */
  'INVALID_STATE',
  'CAPACITY_TOO_SMALL',
  'HOUSING_OCCUPIED',
  'DUPLICATE_BRACKET',
  'GROUP_HAS_HISTORY',
  /** Abonnement terminé ou suspendu : consultation seule (R-AB-2). */
  'SUBSCRIPTION_INACTIVE',
  /** Toutes les places de l'abonnement sont prises (R-AB-5). */
  'SEATS_FULL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Forme commune des prévisions (C-D-6). */
export interface ForecastValue<T = number> {
  kind: 'forecast';
  value: T;
  reliability: 'HISTORY' | 'WEAK_HISTORY' | 'DEFAULT_ASSUMPTION';
}

export interface RateValue {
  value: number | null;
  numerator: number;
  denominator: number;
  reason?: 'NO_DATA' | 'TOO_FEW';
}
