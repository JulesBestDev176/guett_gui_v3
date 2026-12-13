import { Injectable } from '@nestjs/common';
import type { Db } from './prisma.service';
import { Context } from './context';

/** Compteurs lisibles par élevage (`CMD-2026-045`, n° de chargement) : incrément atomique. */
@Injectable()
export class SequenceService {
  async next(db: Db, key: string, farmId: string = Context.farmId()): Promise<number> {
    const rows = await db.$queryRaw<Array<{ value: number }>>`
      INSERT INTO farm_sequences (farm_id, key, value) VALUES (${farmId}::uuid, ${key}, 1)
      ON CONFLICT (farm_id, key) DO UPDATE SET value = farm_sequences.value + 1
      RETURNING value`;
    return Number(rows[0]!.value);
  }

  /** Aligne un compteur sur une valeur minimale (import de données existantes). */
  async atLeast(db: Db, key: string, value: number, farmId: string = Context.farmId()): Promise<void> {
    await db.$executeRaw`
      INSERT INTO farm_sequences (farm_id, key, value) VALUES (${farmId}::uuid, ${key}, ${value})
      ON CONFLICT (farm_id, key) DO UPDATE SET value = GREATEST(farm_sequences.value, ${value})`;
  }
}
