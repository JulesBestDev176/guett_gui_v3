import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, shortText, type ActorRef, type WithMeta } from './common';

// ── Races ─────────────────────────────────────────────────────────────────────

export interface BreedParams {
  candlingDay: number;
  hatchStartDay: number;
  restHours: number;
  closeDay: number;
  turningStopDay: number;
  maturityDays: number;
}

export interface Breed extends WithMeta {
  id: string;
  name: string;
  shortCode: string;
  params: BreedParams;
  notes: string | null;
  active: boolean;
}

export const breedInput = z.object({
  name: shortText,
  shortCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,5}$/, '2 à 5 lettres ou chiffres').optional(),
  params: z.object({
    candlingDay: posInt.max(30),
    hatchStartDay: posInt.max(40),
    restHours: nonNegInt.max(72),
    closeDay: posInt.max(45),
    turningStopDay: posInt.max(40),
    maturityDays: posInt.max(400),
  }),
  notes: note,
}).strict();
export type BreedInput = z.infer<typeof breedInput>;

// ── Pool de reproductrices ────────────────────────────────────────────────────

export type BreederPoolEventType = 'PURCHASE' | 'BORN' | 'DEATH' | 'SALE' | 'CULLED';
export type BreederSex = 'MALE' | 'FEMALE' | 'MIXED';

export interface BreederPoolEventDto {
  id: string;
  date: string;
  type: BreederPoolEventType;
  hatchedOn?: string | null;
  sex: BreederSex;
  quantity: number;
  subGroup: string | null;
  reason: string | null;
  by: ActorRef;
  at: string;
}

export interface BreederPool extends WithMeta {
  id: string;
  breedId: string;
  males: number;
  females: number;
  total: number;
  femalesPerMale: number | null;
  noMale: boolean;
  /** null = pas de coq ; sinon : ratio par rapport aux seuils de l'élevage. */
  ratioStatus: 'OK' | 'TOO_MANY_MALES' | 'TOO_FEW_MALES' | null;
  status: 'ACTIVE' | 'CLOSED';
  events: BreederPoolEventDto[];
}

/** Ajouter des reproducteurs au pool (achat ou nés ici depuis un lot). */
export const addBreedersInput = z.object({
  date: localDate,
  type: z.enum(['PURCHASE', 'BORN']),
  hatchedOn: localDate.optional(),
  males: nonNegInt.max(9999),
  females: nonNegInt.max(9999),
  subGroup: z.string().trim().max(80).optional(),
  reason: note,
}).strict().refine((d) => d.males + d.females > 0, { message: 'Au moins un animal' }).refine(
  (d) => !d.hatchedOn || d.hatchedOn <= d.date,
  { path: ['hatchedOn'], message: 'La naissance ne peut pas être après l’entrée' },
);
export type AddBreedersInput = z.infer<typeof addBreedersInput>;

/** Enregistrer une sortie (décès, vente, réforme). */
export const breederExitInput = z.object({
  date: localDate,
  type: z.enum(['DEATH', 'SALE', 'CULLED']),
  sex: z.enum(['MALE', 'FEMALE', 'MIXED']),
  quantity: posInt,
  subGroup: z.string().trim().max(80).optional(),
  reason: note,
}).strict();
export type BreederExitInput = z.infer<typeof breederExitInput>;

export const breederEventEditInput = z.object({
  quantity: posInt.max(999999),
  date: localDate,
  sex: z.enum(['MALE', 'FEMALE', 'MIXED']),
  reason: z.string().trim().max(500).nullable(),
}).strict();
export type BreederEventEditInput = z.infer<typeof breederEventEditInput>;

/** Impact signé d’une ligne d’historique sur chaque effectif. */
export function breederEventCounts(type: BreederPoolEventType, sex: BreederEventEditInput['sex'], quantity: number) {
  const males = sex === 'FEMALE' ? 0 : sex === 'MALE' ? quantity : Math.ceil(quantity / 2);
  const sign = type === 'PURCHASE' || type === 'BORN' ? 1 : -1;
  return { males: sign * males, females: sign * (quantity - males) };
}
