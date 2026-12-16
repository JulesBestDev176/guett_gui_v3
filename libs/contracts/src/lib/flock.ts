import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, shortText, type ActorRef, type RateValue, type WithMeta } from './common';

export interface Housing extends WithMeta {
  id: string;
  name: string;
  kind: 'BROODER' | 'GROWER' | 'BREEDERS' | 'ISOLATION';
  capacity: number;
  occupied: number;
  free: number;
  inMaintenance: boolean;
}

export const housingInput = z.object({
  name: shortText,
  kind: z.enum(['BROODER', 'GROWER', 'BREEDERS', 'ISOLATION']),
  capacity: posInt.max(100000),
}).strict();

export const updateHousingInput = z.object({
  name: shortText.optional(),
  kind: z.enum(['BROODER', 'GROWER', 'BREEDERS', 'ISOLATION']).optional(),
  capacity: posInt.max(100000).optional(),
  inMaintenance: z.boolean().optional(),
}).strict();
export type UpdateHousingInput = z.infer<typeof updateHousingInput>;

export type LotEventType = 'TRANSFER_IN' | 'DEATH' | 'SALE' | 'CULL' | 'SPLIT_OUT' | 'SPLIT_IN' | 'PROMOTION' | 'MOVE' | 'ADJUSTMENT' | 'VACCINATION';

export interface LotEvent {
  id: string;
  date: string;
  type: LotEventType;
  quantity: number;
  detail: string | null;
  by: ActorRef;
  at: string;
}

export interface HistoricalHatch {
  id: string;
  breedId: string;
  hatchedOn: string;
  source: string | null;
  hatched: number;
  deaths: number;
}

export interface RearingLot extends WithMeta {
  id: string;
  code: string;
  breedId: string;
  hatchedOn: string;
  ageDays: number;
  bracketLabel: string | null;
  initial: number;
  current: number;
  deaths: number;
  sold: number;
  reserved: number;
  housingId: string | null;
  housingName: string | null;
  housingKind: 'BROODER' | 'GROWER' | 'BREEDERS' | 'ISOLATION' | null;
  sex: 'MIXED' | 'MALE' | 'FEMALE';
  goal: 'SALE' | 'RENEWAL' | 'MIXED';
  status: 'ACTIVE' | 'CLOSED';
  mixedOrigins: boolean;
  origins: Array<{ batchId: string; batchCode: string; quantity: number }>;
  events: LotEvent[];
  mortality: RateValue;
  healthAlert: boolean;
}

export const deathInput = z.object({
  date: localDate,
  quantity: posInt,
  cause: z.string().max(80).optional(),
  episodeId: z.string().uuid().optional(),
}).strict();
export type DeathInput = z.infer<typeof deathInput>;

export const moveLotInput = z.object({ date: localDate, housingId: z.string().uuid() }).strict();
export const adjustLotInput = z.object({ date: localDate, delta: z.number().int().refine((v) => v !== 0), reason: z.string().min(3).max(200) }).strict();
export const splitLotInput = z.object({ date: localDate, males: z.number().int().min(0), females: z.number().int().min(0) }).strict();
export const promoteInput = z.object({
  date: localDate,
  males: nonNegInt.max(9999),
  females: nonNegInt.max(9999),
}).strict().refine((d) => d.males + d.females > 0, { message: 'Au moins un animal' });
export type PromoteInput = z.infer<typeof promoteInput>;
export const weighingInput = z.object({ date: localDate, sampleSize: posInt, totalGrams: posInt }).strict();
export const lotNoteInput = z.object({ note }).strict();

/** Fermeture manuelle d'un lot avec sort des animaux restants. */
export const closeLotInput = z.object({
  date: localDate,
  reason: z.string().trim().max(500).optional(),
  remainderFate: z.enum(['SOLD', 'DEAD', 'CULLED']),
}).strict();
export type CloseLotInput = z.infer<typeof closeLotInput>;
