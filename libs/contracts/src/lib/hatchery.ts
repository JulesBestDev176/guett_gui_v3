import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, shortText, type ActorRef, type ForecastValue, type RateValue, type WithMeta } from './common';

export type IncubatorType = 'AUTOMATIC' | 'MANUAL';
export type IncubatorStatus = 'ACTIVE' | 'MAINTENANCE' | 'OUT_OF_SERVICE';

export interface TurningSlot {
  time: string;
  done: boolean;
  doneBy: ActorRef | null;
  doneAt: string | null;
}

export interface IncubatorNextEvent {
  kind: 'CANDLING' | 'HATCH' | 'TRANSFER' | 'CLOSE';
  batchId: string;
  batchNumber: number;
  date: string;
  isToday: boolean;
  isLate: boolean;
}

export interface Incubator extends WithMeta {
  id: string;
  name: string;
  type: IncubatorType;
  capacity: number;
  turnsPerDay: number;
  status: IncubatorStatus;
  occupied: number;
  free: number;
  segments: Array<{ batchId: string; breedId: string; eggs: number }>;
  nextEvent: IncubatorNextEvent | null;
  turningToday: TurningSlot[];
}

export const incubatorInput = z.object({
  name: shortText,
  type: z.enum(['AUTOMATIC', 'MANUAL']),
  capacity: posInt.max(10000),
  turnsPerDay: nonNegInt.max(12).default(3),
}).strict();
export type IncubatorInput = z.infer<typeof incubatorInput>;

export type BatchStatus = 'INCUBATING' | 'HATCHING' | 'CLOSED' | 'CANCELLED';

export interface BatchCalendarDto {
  loadedOn: string;
  candlingOn: string;
  hatchStartOn: string;
  transferOn: string;
  closeOn: string;
}

export interface BatchSource {
  collectionId: string;
  collectionDate: string;
  lotCode: string;
  quantity: number;
  ageDays: number;
}

export interface Candling {
  id: string;
  date: string;
  examined: number;
  fertile: number;
  clear: number;
  dead: number;
  doubtful: number;
  by: ActorRef;
}

export interface Removal {
  id: string;
  date: string;
  day: number;
  quantity: number;
  reason: string;
  by: ActorRef;
}

export interface HatchRecord {
  id: string;
  date: string;
  alive: number;
  weak: number;
  deadAtHatch: number;
  by: ActorRef;
}

export interface IncubationBatch extends WithMeta {
  id: string;
  number: number;
  code: string;
  incubatorId: string;
  incubatorName: string;
  breedId: string;
  status: BatchStatus;
  calendar: BatchCalendarDto;
  day: number;
  loaded: number;
  removed: number;
  hatched: number;
  transferred: number;
  present: number;
  readyToTransfer: number;
  sources: BatchSource[];
  candlings: Candling[];
  removals: Removal[];
  hatches: HatchRecord[];
  expectedChicks: ForecastValue | null;
  /** Sujets déjà réservés sur ce chargement (commandes ouvertes non livrées). */
  reservedChicks: number;
  fertility: RateValue;
  hatchRate: RateValue;
  closedOn: string | null;
  closeBreakdown: Array<{ reason: string; quantity: number }>;
}

export interface LoadProposal {
  breedId: string;
  free: number;
  rows: Array<{ collectionId: string; date: string; available: number; ageDays: number; freshness: 'FRESH' | 'SOON' | 'EXPIRED'; proposed: number; lotCode: string }>;
  tooOld: Array<{ date: string; available: number }>;
  calendarIfToday: BatchCalendarDto;
}

export const loadBatchInput = z.object({
  date: localDate,
  breedId: z.string().uuid(),
  sources: z.array(z.object({ collectionId: z.string().uuid(), quantity: posInt })).min(1),
  overrideReason: note,
}).strict();
export type LoadBatchInput = z.infer<typeof loadBatchInput>;

export const candlingInput = z.object({
  date: localDate,
  examined: nonNegInt,
  fertile: nonNegInt,
  clear: nonNegInt,
  dead: nonNegInt,
  doubtful: nonNegInt,
}).strict().refine((c) => c.fertile + c.clear + c.dead + c.doubtful === c.examined, {
  message: 'Le total doit être égal aux œufs examinés',
  path: ['examined'],
});
export type CandlingInput = z.infer<typeof candlingInput>;

export const REMOVAL_REASONS = ['INFERTILE', 'EARLY_DEATH', 'MID_DEATH', 'LATE_DEATH', 'DEAD_IN_SHELL', 'CRACKED', 'CONTAMINATED', 'OTHER'] as const;

export const removalInput = z.object({
  date: localDate,
  quantity: posInt,
  reason: z.enum(REMOVAL_REASONS),
  note,
}).strict();
export type RemovalInput = z.infer<typeof removalInput>;

export const hatchInput = z.object({
  date: localDate,
  alive: nonNegInt,
  weak: nonNegInt,
  deadAtHatch: nonNegInt,
}).strict();
export type HatchInput = z.infer<typeof hatchInput>;

export const closeBatchInput = z.object({
  date: localDate,
  breakdown: z.array(z.object({ reason: z.enum(REMOVAL_REASONS), quantity: posInt })),
  earlyReason: note,
}).strict();
export type CloseBatchInput = z.infer<typeof closeBatchInput>;

export const turningInput = z.object({ date: localDate, time: z.string().regex(/^\d{2}:\d{2}$/) }).strict();
export type TurningInput = z.infer<typeof turningInput>;

export const transferInput = z.object({
  date: localDate,
  sources: z.array(z.object({ batchId: z.string().uuid(), quantity: posInt })).min(1),
  target: z.union([
    z.object({ kind: z.literal('NEW'), housingId: z.string().uuid() }),
    z.object({ kind: z.literal('EXISTING'), lotId: z.string().uuid() }),
  ]),
  vaccinate: z.boolean(),
  vaccineName: z.string().max(80).optional(),
}).strict();
export type TransferInput = z.infer<typeof transferInput>;
