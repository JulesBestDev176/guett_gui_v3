import { Injectable } from '@nestjs/common';
import type { EggCollection as CollectionDto, EggLot as EggLotDto, FarmSettings } from '@guettgui/contracts';
import { addDays, eggAge, eggFreshness, type LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { EggCollection, EggLot } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';

/** Lignes Prisma → DTO de libs/contracts (même forme que le mode démo). */
@Injectable()
export class EggsView {
  constructor(private readonly meta: MetaService, private readonly breeding: BreedingFacade) {}

  usable(c: EggCollection): number {
    return c.collected - c.damaged;
  }

  async collections(db: Db, rows: EggCollection[], today: LocalDate, settings: FarmSettings): Promise<CollectionDto[]> {
    if (rows.length === 0) return [];
    const [pools, lots] = await Promise.all([
      this.breeding.pools([...new Set(rows.map((c) => c.poolId))]),
      db.eggLot.findMany({ where: { farmId: Context.farmId(), id: { in: [...new Set(rows.map((c) => c.eggLotId))] } }, select: { id: true, code: true } }),
    ]);
    const lotCode = new Map(lots.map((l) => [l.id, l.code]));
    return rows.map((c) => {
      const date = toLocal(c.collectedOn);
      const age = eggAge(date, today);
      const pool = pools.get(c.poolId);
      return {
        id: c.id, date, poolId: c.poolId, poolCode: pool ? pool.breedName : '?', breedId: c.breedId, collected: c.collected, damaged: c.damaged,
        usable: this.usable(c), available: c.available, fertility: c.fertility, lotId: c.eggLotId, lotCode: lotCode.get(c.eggLotId) ?? '—',
        ageDays: age, freshness: eggFreshness(age, settings), meta: this.meta.meta(c),
      };
    });
  }

  async eggLots(db: Db, rows: EggLot[], today: LocalDate, settings: FarmSettings): Promise<EggLotDto[]> {
    if (rows.length === 0) return [];
    const lotIds = rows.map((l) => l.id);
    const cutoff = fromLocal(addDays(today, -settings.hatchingMaxAgeDays));
    const [sums, hatchableSums] = await Promise.all([
      db.eggCollection.groupBy({
        by: ['eggLotId'],
        where: { farmId: Context.farmId(), eggLotId: { in: lotIds } },
        _sum: { collected: true, damaged: true, available: true },
      }),
      db.eggCollection.groupBy({
        by: ['eggLotId'],
        where: { farmId: Context.farmId(), eggLotId: { in: lotIds }, fertility: 'FERTILE_EXPECTED', collectedOn: { gte: cutoff } },
        _sum: { available: true },
      }),
    ]);
    return rows.map((l) => {
      const s = sums.find((x) => x.eggLotId === l.id)?._sum;
      const collected = s?.collected ?? 0;
      const avail = s?.available ?? 0;
      const hatchable = hatchableSums.find((x) => x.eggLotId === l.id)?._sum?.available ?? 0;
      const endDate = toLocal(l.endDate);
      return {
        id: l.id, code: l.code, breedId: l.breedId, startDate: toLocal(l.startDate), endDate, lotDays: l.lotDays,
        status: avail === 0 && endDate < today ? 'DEPLETED' : endDate >= today ? 'OPEN' : 'CLOSED',
        collected, usable: collected - (s?.damaged ?? 0), available: avail, hatchable, meta: this.meta.meta(l),
      };
    });
  }
}
