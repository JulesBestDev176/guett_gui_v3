import { Injectable } from '@nestjs/common';
import type { Housing as HousingDto, RearingLot as LotDto } from '@guettgui/contracts';
import { bracketFor, diffDays, rate, type LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { iso, toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { Housing, LotEvent, RearingLot } from '../../../generated/prisma/client';
import { HatcheryFacade } from '../../hatchery/facade';
import { readFarmSettings } from '../../breeding/infrastructure/farm-settings';
import { FlockPorts } from './flock.ports';

/** Seuil d'affichage repris du mode démo (lecture seule, pas un paramètre d'élevage). */

/**
 * Lignée de chaque lot : lui-même puis ses parents (sous-lots issus d'un tri, R-L-5).
 * Un sous-lot hérite ainsi des origines (chargements, lots d'œufs) de son lot parent.
 */
export async function lotLineage(db: Db, lotIds: string[]): Promise<Map<string, string[]>> {
  const farmId = Context.farmId();
  const parentOf = new Map<string, string | null>();
  let todo = [...new Set(lotIds)];
  while (todo.length) {
    const rows = await db.rearingLot.findMany({ where: { farmId, id: { in: todo } }, select: { id: true, parentId: true } });
    rows.forEach((r) => parentOf.set(r.id, r.parentId));
    todo = [...new Set(rows.map((r) => r.parentId).filter((p): p is string => !!p && !parentOf.has(p)))];
  }
  return new Map(lotIds.map((id) => {
    const line: string[] = [];
    for (let cur: string | null | undefined = id; cur && !line.includes(cur); cur = parentOf.get(cur)) line.push(cur);
    return [id, line];
  }));
}

/** Paramètres de mortalité de l'élevage (R-S-5) : valeurs de départ complétées par celles de l'élevage. */
async function mortalitySettings(db: Db): Promise<{ alertPercent: number; minAgeDays: number }> {
  const s = await readFarmSettings(db);
  return { alertPercent: s.dailyMortalityAlertPercent, minAgeDays: s.mortalityMinAgeDays };
}

export interface LotCounts {
  initial: number;
  deaths: number;
  sold: number;
  current: number;
}

export function lotCounts(events: LotEvent[]): LotCounts {
  const sumOf = (types: string[]) => events.filter((e) => types.includes(e.type)).reduce((a, e) => a + e.quantity, 0);
  const initial = sumOf(['TRANSFER_IN', 'SPLIT_IN']);
  const deaths = sumOf(['DEATH']);
  const sold = sumOf(['SALE']);
  const out = sumOf(['CULL', 'SPLIT_OUT', 'PROMOTION']);
  const adj = sumOf(['ADJUSTMENT']);
  return { initial, deaths, sold, current: initial - deaths - sold - out + adj };
}

@Injectable()
export class FlockView {
  constructor(private readonly meta: MetaService, private readonly ports: FlockPorts, private readonly hatchery: HatcheryFacade) {}

  async brackets(db: Db) {
    const rows = await db.ageBracket.findMany({ where: { farmId: Context.farmId() }, orderBy: { sort: 'asc' } });
    return rows.map((b) => ({ id: b.id, code: b.code, label: b.label, minDays: b.minDays, maxDays: b.maxDays }));
  }

  async lots(db: Db, rows: RearingLot[], today: LocalDate): Promise<LotDto[]> {
    if (rows.length === 0) return [];
    const farmId = Context.farmId();
    const ids = rows.map((l) => l.id);
    const [events, brackets, housings, reserved, ongoing, lineage, mortality] = await Promise.all([
      db.lotEvent.findMany({ where: { farmId, lotId: { in: ids } }, orderBy: { createdAt: 'desc' } }),
      this.brackets(db),
      db.housing.findMany({ where: { farmId, id: { in: rows.map((l) => l.housingId).filter((x): x is string => !!x) } }, select: { id: true, name: true, kind: true } }),
      this.ports.reserved(ids),
      this.ports.ongoingEpisodes(ids),
      lotLineage(db, ids),
      mortalitySettings(db),
    ]);
    // Entrées des lots parents (sous-lots triés) : origines héritées.
    const ancestors = [...new Set([...lineage.values()].flatMap((l) => l.slice(1)))];
    const inherited = ancestors.length
      ? await db.lotEvent.findMany({ where: { farmId, lotId: { in: ancestors }, type: 'TRANSFER_IN', batchId: { not: null } }, orderBy: { createdAt: 'desc' } })
      : [];
    const transfersAll = [...events.filter((e) => e.type === 'TRANSFER_IN' && e.batchId), ...inherited];
    const batchIds = [...new Set(transfersAll.map((e) => e.batchId!))];
    const batches = await this.hatchery.batchesInfo(batchIds, db);
    return rows.map((lot) => {
      const ev = events.filter((e) => e.lotId === lot.id);
      const k = lotCounts(ev);
      const hatchedOn = toLocal(lot.hatchedOn);
      const age = diffDays(today, hatchedOn);
      const line = lineage.get(lot.id) ?? [lot.id];
      const origin = line.find((id) => transfersAll.some((e) => e.lotId === id));
      const transfers = transfersAll.filter((e) => e.lotId === origin).reverse();
      // R-S-5 : mortalité du jour rapportée à l'effectif du matin.
      const deathsToday = ev.filter((e) => e.type === 'DEATH' && toLocal(e.date) === today).reduce((a, e) => a + e.quantity, 0);
      const morning = k.current + deathsToday;
      return {
        id: lot.id, code: lot.code, breedId: lot.breedId, hatchedOn, ageDays: age, bracketLabel: bracketFor(brackets, hatchedOn, today)?.label ?? null,
        initial: k.initial, current: k.current, deaths: k.deaths, sold: k.sold, reserved: reserved.get(lot.id) ?? 0,
        housingId: lot.housingId, housingName: housings.find((h) => h.id === lot.housingId)?.name ?? null, housingKind: housings.find((h) => h.id === lot.housingId)?.kind ?? null, sex: lot.sex, goal: lot.goal, status: lot.status,
        mixedOrigins: new Set(transfers.map((e) => e.batchId)).size > 1,
        origins: [...transfers.reduce((m, e) => m.set(e.batchId!, (m.get(e.batchId!) ?? 0) + e.quantity), new Map<string, number>())]
          .map(([batchId, quantity]) => ({ batchId, batchCode: `n° ${batches.get(batchId)?.number ?? '?'}`, quantity })),
        events: ev.map((e) => ({ id: e.id, date: toLocal(e.date), type: e.type, quantity: e.quantity, detail: e.detail, by: this.meta.actor(e.createdBy), at: iso(e.createdAt) })),
        mortality: age < mortality.minAgeDays ? { value: null, numerator: k.deaths, denominator: k.initial, reason: 'TOO_FEW' } : rate(k.deaths, k.initial),
        healthAlert: ongoing.has(lot.id) || (morning > 0 && (deathsToday * 100) / morning > mortality.alertPercent),
        meta: this.meta.meta(lot),
      };
    });
  }

  async lot(db: Db, row: RearingLot, today: LocalDate): Promise<LotDto> {
    return (await this.lots(db, [row], today))[0]!;
  }

  /** Occupation = Σ effectifs actuels des lots actifs du bâtiment. */
  async occupancy(db: Db, housingIds: string[]): Promise<Map<string, number>> {
    if (housingIds.length === 0) return new Map();
    const rows = await db.rearingLot.groupBy({ by: ['housingId'], where: { farmId: Context.farmId(), status: 'ACTIVE', housingId: { in: housingIds } }, _sum: { currentCount: true } });
    return new Map(rows.map((r) => [r.housingId!, r._sum.currentCount ?? 0]));
  }

  async housings(db: Db, rows: Housing[]): Promise<HousingDto[]> {
    const occ = await this.occupancy(db, rows.map((h) => h.id));
    return rows.map((h) => {
      const occupied = occ.get(h.id) ?? 0;
      return { id: h.id, name: h.name, kind: h.kind, capacity: h.capacity, occupied, free: Math.max(0, h.capacity - occupied), inMaintenance: h.inMaintenance, meta: this.meta.meta(h) };
    });
  }
}
