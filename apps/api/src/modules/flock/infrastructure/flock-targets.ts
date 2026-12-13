import { Injectable } from '@nestjs/common';
import type { LocalDate } from '@guettgui/domain';
import { created } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { FarmTime } from '../../../core/farm-time.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { BreedingFacade } from '../../breeding/facade';
import type { TargetLabels } from '../../health/target-labels';

/** Implémentation de `TARGET_LABELS` (module santé) à partir des lots et des façades reproducteurs. */
@Injectable()
export class FlockTargets implements TargetLabels {
  constructor(private readonly prisma: PrismaService, private readonly breeding: BreedingFacade, private readonly time: FarmTime) {}

  async lots(ids: string[]): Promise<Map<string, { code: string; current: number; active: boolean }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.rearingLot.findMany({ where: { farmId: Context.farmId(), id: { in: ids } }, select: { id: true, code: true, currentCount: true, status: true } });
    return new Map(rows.map((l) => [l.id, { code: l.code, current: l.currentCount, active: l.status === 'ACTIVE' }]));
  }

  async animals(ids: string[]): Promise<Map<string, { tag: string }>> {
    const m = await this.breeding.animalLabels(ids);
    return new Map([...m].map(([id, tag]) => [id, { tag }]));
  }

  async groups(ids: string[]): Promise<Map<string, { name: string }>> {
    const m = await this.breeding.groupLabels(ids);
    return new Map([...m].map(([id, name]) => [id, { name }]));
  }

  async lotDeaths(windows: Array<{ lotId: string; from: LocalDate; to: LocalDate | null }>): Promise<number[]> {
    if (windows.length === 0) return [];
    const today = await this.time.today();
    const rows = await this.prisma.lotEvent.findMany({ where: { farmId: Context.farmId(), type: 'DEATH', lotId: { in: [...new Set(windows.map((w) => w.lotId))] } }, select: { lotId: true, date: true, quantity: true } });
    return windows.map((w) => {
      const to = w.to ?? today;
      return rows.filter((r) => r.lotId === w.lotId && toLocal(r.date) >= w.from && toLocal(r.date) <= to).reduce((a, r) => a + r.quantity, 0);
    });
  }

  async recordLotVaccination(db: Db, e: { lotId: string; date: LocalDate; vaccine: string }): Promise<void> {
    const lot = await db.rearingLot.findFirst({ where: { id: e.lotId, farmId: Context.farmId() }, select: { id: true, currentCount: true } });
    if (!lot) return;
    await db.lotEvent.create({ data: { ...created(), lotId: lot.id, date: fromLocal(e.date), type: 'VACCINATION', quantity: lot.currentCount, detail: e.vaccine, batchId: null } });
  }
}
