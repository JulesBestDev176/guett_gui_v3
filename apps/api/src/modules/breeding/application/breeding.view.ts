import { Injectable } from '@nestjs/common';
import type { Breed as BreedDto, BreederPool as PoolDto, BreedParams } from '@guettgui/contracts';
import { ratioCheck } from '@guettgui/domain';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { Breed, BreederPool, BreederPoolEvent } from '../../../generated/prisma/client';
import { readFarmSettings } from '../infrastructure/farm-settings';
import { toLocal } from '../../../core/dates';

@Injectable()
export class BreedingView {
  constructor(private readonly meta: MetaService) {}

  breed(b: Breed): BreedDto {
    return {
      id: b.id, name: b.name, shortCode: b.shortCode,
      params: { ...(b.params as unknown as BreedParams) },
      notes: b.notes, active: b.active, meta: this.meta.meta(b),
    };
  }

  async pool(db: Db, p: BreederPool, events: BreederPoolEvent[]): Promise<PoolDto> {
    const settings = await readFarmSettings(db);
    const r = ratioCheck(p.maleCount, p.femaleCount, settings.femalesPerMaleTarget);
    const ratioStatus: PoolDto['ratioStatus'] = r.femalesPerMale === null ? null
      : r.femalesPerMale < settings.femalesPerMaleTarget ? 'TOO_MANY_MALES'
      : r.femalesPerMale > settings.femalesPerMaleMax ? 'TOO_FEW_MALES'
      : 'OK';
    return {
      id: p.id, breedId: p.breedId,
      males: p.maleCount, females: p.femaleCount, total: p.maleCount + p.femaleCount,
      femalesPerMale: r.femalesPerMale, noMale: r.noMale, ratioStatus,
      status: p.status,
      events: events.map((e) => ({
        id: e.id, date: toLocal(e.date), type: e.type, sex: e.sex,
        hatchedOn: e.hatchedOn ? toLocal(e.hatchedOn) : e.type === 'BORN' && !e.lotId ? toLocal(e.date) : null,
        quantity: e.quantity, subGroup: e.subGroup ?? null, reason: e.reason ?? null,
        by: this.meta.actor(e.createdBy), at: e.createdAt.toISOString(),
      })),
      meta: this.meta.meta(p),
    };
  }
}
