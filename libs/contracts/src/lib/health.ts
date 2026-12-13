import { z } from 'zod';
import { localDate, note, posInt, shortText, type ActorRef, type WithMeta } from './common';

export interface HealthEpisode extends WithMeta {
  id: string;
  target: { kind: 'LOT' | 'ANIMAL' | 'GROUP'; ref: string; label: string };
  startedOn: string;
  endedOn: string | null;
  status: 'ONGOING' | 'CLOSED';
  symptoms: string[];
  suspicion: string | null;
  diagnosis: string | null;
  deaths: number;
  severe: boolean;
  treatments: Treatment[];
}

export interface Treatment {
  id: string;
  date: string;
  productName: string;
  dose: string;
  adviceSource: 'VETERINARIAN' | 'PACKAGE_LEAFLET' | 'VALIDATED_PROTOCOL' | 'INTERNAL_EXPERIENCE' | 'OTHER';
  durationDays: number | null;
  withdrawalDays: number | null;
  by: ActorRef;
}

export const episodeInput = z.object({
  target: z.object({ kind: z.enum(['LOT', 'ANIMAL', 'GROUP']), ref: z.string().uuid() }),
  startedOn: localDate,
  symptoms: z.array(z.string().max(80)).min(1),
  suspicion: z.string().max(120).optional(),
  note,
}).strict();

export const treatmentInput = z.object({
  date: localDate,
  productName: shortText,
  dose: z.string().trim().min(1).max(120),
  adviceSource: z.enum(['VETERINARIAN', 'PACKAGE_LEAFLET', 'VALIDATED_PROTOCOL', 'INTERNAL_EXPERIENCE', 'OTHER']),
  durationDays: posInt.max(60).optional(),
  withdrawalDays: z.number().int().min(0).max(120).optional(),
}).strict();

export interface Vaccination extends WithMeta {
  id: string;
  lotId: string;
  lotCode: string;
  vaccine: string;
  dueOn: string;
  doneOn: string | null;
  doneBy: ActorRef | null;
}

export const vaccinationDoneInput = z.object({ date: localDate, batchNumber: z.string().max(40).optional() }).strict();
