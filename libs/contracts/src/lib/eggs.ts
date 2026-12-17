import { z } from 'zod';
import { localDate, nonNegInt, note, posInt, type WithMeta } from './common';

export type EggFertility = 'FERTILE_EXPECTED' | 'NON_FERTILE';
export type EggFreshness = 'FRESH' | 'SOON' | 'EXPIRED';

export interface EggCollection extends WithMeta {
  id: string;
  date: string;
  poolId: string;
  poolCode: string;
  breedId: string;
  collected: number;
  damaged: number;
  usable: number;
  available: number;
  fertility: EggFertility;
  lotId: string;
  lotCode: string;
  ageDays: number;
  freshness: EggFreshness;
}

export interface EggLot extends WithMeta {
  id: string;
  code: string;
  breedId: string;
  startDate: string;
  endDate: string;
  lotDays: number;
  status: 'OPEN' | 'CLOSED' | 'DEPLETED';
  collected: number;
  usable: number;
  available: number;
  /** Sous-ensemble de available encore valides pour la couvaison (fertile + âge ≤ hatchingMaxAgeDays). */
  hatchable: number;
}

export interface EggStockSummary {
  total: number;
  hatchable: number;
  table: number;
  soon: number;
  expired: number;
  byBreed: Array<{ breedId: string; hatchable: number; table: number }>;
}

export interface LayingDay {
  date: string;
  breedId: string;
  collected: number;
}

export const eggCollectionInput = z.object({
  date: localDate,
  poolId: z.string().uuid(),
  collected: nonNegInt.max(10000),
  damaged: nonNegInt.max(10000).default(0),
  notes: note,
}).strict().refine((v) => v.damaged <= v.collected, { message: 'Plus d’œufs abîmés que ramassés', path: ['damaged'] });
export type EggCollectionInput = z.infer<typeof eggCollectionInput>;

export type EggMovementType = 'INCUBATION' | 'SALE_HATCHING' | 'SALE_TABLE' | 'HOUSEHOLD' | 'LOSS' | 'EXPIRED' | 'ADJUSTMENT' | 'SOFT_SHELL' | 'CRACKED' | 'SMALL' | 'DIRTY' | 'DEFORMED' | 'GIFT' | 'OTHER';

export const eggExitInput = z.object({
  date: localDate,
  type: z.enum(['HOUSEHOLD', 'LOSS', 'EXPIRED', 'ADJUSTMENT', 'SOFT_SHELL', 'CRACKED', 'SMALL', 'DIRTY', 'DEFORMED', 'GIFT', 'OTHER']),
  items: z.array(z.object({ collectionId: z.string().uuid(), quantity: posInt })).min(1),
  reason: note,
}).strict();
export type EggExitInput = z.infer<typeof eggExitInput>;
