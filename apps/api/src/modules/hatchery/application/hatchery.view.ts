import { readFarmSettings } from '../../breeding/infrastructure/farm-settings';
import { Injectable } from '@nestjs/common';
import type { BreedParams, IncubationBatch as BatchDto, Incubator as IncubatorDto, IncubatorNextEvent } from '@guettgui/contracts';
import { aggregateRates, batchCalendar, expectedChicks, incubationDay, needsTurning, rate, turningSlots, type LocalDate, type Rate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { fromLocal, iso, toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { BatchSource, Candling, EggRemoval, HatchRecord, IncubationBatch, Incubator } from '../../../generated/prisma/client';
import { EggsFacade } from '../../eggs/facade';
import { HatcheryPorts } from './hatchery.ports';

export const BATCH_INCLUDE = {
  incubator: true,
  candlingByBatchId: { orderBy: { createdAt: 'asc' } },
  eggRemovalByBatchId: { orderBy: { createdAt: 'asc' } },
  hatchRecordByBatchId: { orderBy: { createdAt: 'asc' } },
  batchSourceByBatchId: true,
} as const;

export type BatchFull = IncubationBatch & {
  incubator: Incubator;
  candlingByBatchId: Candling[];
  eggRemovalByBatchId: EggRemoval[];
  hatchRecordByBatchId: HatchRecord[];
  batchSourceByBatchId: BatchSource[];
};

export interface Counts {
  loaded: number;
  removed: number;
  hatched: number;
  alive: number;
  transferred: number;
  /** Œufs encore en couveuse. */
  present: number;
  /** Poussins éclos pas encore sortis. */
  ready: number;
}

export const OPEN_STATUSES = ['INCUBATING', 'HATCHING'] as const;

export function paramsOf(b: IncubationBatch): BreedParams {
  return b.params as unknown as BreedParams;
}

export function countsOf(b: Omit<BatchFull, 'incubator' | 'candlingByBatchId'>, transferred: number): Counts {
  const loaded = b.batchSourceByBatchId.reduce((a, s) => a + s.quantity, 0) || b.quantity;
  const removed = b.eggRemovalByBatchId.reduce((a, r) => a + r.quantity, 0);
  const hatched = b.hatchRecordByBatchId.reduce((a, h) => a + h.alive + h.weak + h.deadAtHatch, 0);
  const alive = b.hatchRecordByBatchId.reduce((a, h) => a + h.alive + h.weak, 0);
  return { loaded, removed, hatched, alive, transferred, present: loaded - removed - hatched, ready: alive - transferred };
}

export function batchCode(b: IncubationBatch, incubatorName: string): string {
  return `C${incubatorName.replace(/\D/g, '') || '0'}-${String(b.number).padStart(3, '0')}`;
}

@Injectable()
export class HatcheryView {
  constructor(private readonly meta: MetaService, private readonly ports: HatcheryPorts, private readonly eggs: EggsFacade) {}

  transferred(db: Db, batchIds: string[]): Promise<Map<string, number>> {
    return batchIds.length ? this.ports.transferred(db, batchIds) : Promise.resolve(new Map());
  }

  /** Taux historiques par race (fécondité, éclosion) sur les chargements mirés. */
  async breedRates(db: Db, breedIds: string[], from?: LocalDate, to?: LocalDate): Promise<Map<string, { fertility: Rate; hatch: Rate }>> {
    const out = new Map<string, { fertility: Rate; hatch: Rate }>();
    if (breedIds.length === 0) return out;
    const batches = await db.incubationBatch.findMany({
      where: { farmId: Context.farmId(), breedId: { in: breedIds }, candlingByBatchId: { some: {} }, loadedOn: { gte: from ? fromLocal(from) : undefined, lte: to ? fromLocal(to) : undefined } },
      include: { candlingByBatchId: true, hatchRecordByBatchId: true },
    });
    for (const breedId of breedIds) {
      const fert: Rate[] = [];
      const hatch: Rate[] = [];
      for (const b of batches.filter((x) => x.breedId === breedId)) {
        const fertile = b.candlingByBatchId.reduce((a, c) => a + c.fertile, 0);
        fert.push(rate(fertile, b.candlingByBatchId.reduce((a, c) => a + c.examined, 0)));
        if (b.status === 'CLOSED') hatch.push(rate(b.hatchRecordByBatchId.reduce((a, h) => a + h.alive + h.weak + h.deadAtHatch, 0), fertile));
      }
      out.set(breedId, { fertility: aggregateRates(fert), hatch: aggregateRates(hatch) });
    }
    return out;
  }

  async batches(db: Db, rows: BatchFull[], today: LocalDate): Promise<BatchDto[]> {
    if (rows.length === 0) return [];
    const batchIds = rows.map((b) => b.id);
    const [transferred, sources, rates, settings, reservedMap] = await Promise.all([
      this.transferred(db, batchIds),
      this.eggs.collectionsInfo([...new Set(rows.flatMap((b) => b.batchSourceByBatchId.map((s) => s.collectionId)))], db),
      this.breedRates(db, [...new Set(rows.map((b) => b.breedId))]),
      readFarmSettings(db),
      this.ports.reservedByBatch(batchIds),
    ]);
    return rows.map((b) => {
      const k = countsOf(b, transferred.get(b.id) ?? 0);
      const cal = batchCalendar(toLocal(b.loadedOn), paramsOf(b));
      const examined = b.candlingByBatchId.reduce((a, c) => a + c.examined, 0);
      const fertile = b.candlingByBatchId.reduce((a, c) => a + c.fertile, 0);
      const r = rates.get(b.breedId)!;
      // Hypothèse paramétrée de l'élevage tant qu'il n'y a pas d'historique (fiabilité « DEFAULT_ASSUMPTION »).
      const f = r.fertility.value ?? settings.defaultFertilityPercent / 100;
      const h = r.hatch.value ?? settings.defaultHatchPercent / 100;
      const open = b.status !== 'CLOSED' && b.status !== 'CANCELLED';
      return {
        id: b.id, number: b.number, code: batchCode(b, b.incubator.name),
        incubatorId: b.incubatorId, incubatorName: b.incubator.name, breedId: b.breedId, status: b.status,
        calendar: { loadedOn: cal.loadedOn, candlingOn: cal.candlingOn, hatchStartOn: cal.hatchStartOn, transferOn: cal.transferOn, closeOn: cal.closeOn },
        day: incubationDay(cal.loadedOn, toLocal(b.closedOn) ?? today),
        loaded: k.loaded, removed: k.removed, hatched: k.hatched, transferred: k.transferred, present: k.present, readyToTransfer: k.ready,
        sources: b.batchSourceByBatchId.map((s) => {
          const c = sources.get(s.collectionId);
          return { collectionId: s.collectionId, collectionDate: c?.date ?? '', lotCode: c?.lotCode ?? '—', quantity: s.quantity, ageDays: s.ageDays };
        }),
        candlings: b.candlingByBatchId.map((c) => ({ id: c.id, date: toLocal(c.date), examined: c.examined, fertile: c.fertile, clear: c.clear, dead: c.dead, doubtful: c.doubtful, by: this.meta.actor(c.createdBy) })),
        removals: b.eggRemovalByBatchId.filter((x) => !x.atClose).map((x) => ({ id: x.id, date: toLocal(x.date), day: x.day, quantity: x.quantity, reason: x.reason, by: this.meta.actor(x.createdBy) })),
        hatches: b.hatchRecordByBatchId.map((x) => ({ id: x.id, date: toLocal(x.date), alive: x.alive, weak: x.weak, deadAtHatch: x.deadAtHatch, by: this.meta.actor(x.createdBy) })),
        expectedChicks: open && k.hatched === 0
          ? { kind: 'forecast', value: expectedChicks(k.present, f, h, b.candlingByBatchId.length > 0), reliability: r.fertility.denominator >= 100 ? 'HISTORY' : r.fertility.denominator >= 20 ? 'WEAK_HISTORY' : 'DEFAULT_ASSUMPTION' }
          : null,
        reservedChicks: reservedMap.get(b.id) ?? 0,
        fertility: rate(fertile, examined),
        hatchRate: rate(k.hatched, fertile),
        closedOn: toLocal(b.closedOn),
        closeBreakdown: b.eggRemovalByBatchId.filter((x) => x.atClose).map((x) => ({ reason: x.reason, quantity: x.quantity })),
        meta: this.meta.meta(b),
      };
    });
  }

  async incubators(db: Db, rows: Incubator[], today: LocalDate): Promise<IncubatorDto[]> {
    if (rows.length === 0) return [];
    const farmId = Context.farmId();
    const ids = rows.map((i) => i.id);
    const open = await db.incubationBatch.findMany({ where: { farmId, incubatorId: { in: ids }, status: { in: [...OPEN_STATUSES] } }, include: BATCH_INCLUDE });
    const [transferred, turnings] = await Promise.all([
      this.transferred(db, open.map((b) => b.id)),
      db.turningCheck.findMany({ where: { farmId, incubatorId: { in: ids }, date: new Date(`${today}T00:00:00.000Z`) } }),
    ]);
    return rows.map((i) => {
      const mine = open.filter((b) => b.incubatorId === i.id);
      const segs = mine.map((b) => {
        const k = countsOf(b, transferred.get(b.id) ?? 0);
        return { batchId: b.id, breedId: b.breedId, eggs: k.loaded - k.removed - k.transferred };
      });
      const occupied = segs.reduce((a, s) => a + s.eggs, 0);
      const events = mine
        .map((b) => {
          const cal = batchCalendar(toLocal(b.loadedOn), paramsOf(b));
          const k = countsOf(b, transferred.get(b.id) ?? 0);
          let e: { kind: IncubatorNextEvent['kind']; date: string };
          if (b.candlingByBatchId.length === 0) e = { kind: 'CANDLING', date: cal.candlingOn };
          else if (k.hatched === 0) e = { kind: 'HATCH', date: cal.hatchStartOn };
          else if (k.ready > 0) e = { kind: 'TRANSFER', date: cal.transferOn };
          else e = { kind: 'CLOSE', date: cal.closeOn };
          return { ...e, batchId: b.id, batchNumber: b.number };
        })
        .sort((a, b) => (a.date < b.date ? -1 : 1));
      const next = events[0];
      const needs = i.type === 'MANUAL' && mine.some((b) => needsTurning(incubationDay(toLocal(b.loadedOn), today), paramsOf(b)));
      const slots = needs ? turningSlots(i.turnsPerDay) : [];
      return {
        id: i.id, name: i.name, type: i.type, capacity: i.capacity, turnsPerDay: i.turnsPerDay, status: i.status, occupied, free: Math.max(0, i.capacity - occupied), segments: segs,
        nextEvent: next ? { ...next, isToday: next.date === today, isLate: next.date < today } : null,
        turningToday: slots.map((time) => {
          const t = turnings.find((x) => x.incubatorId === i.id && x.slot === time);
          return { time, done: !!t, doneBy: t ? this.meta.actor(t.createdBy) : null, doneAt: t ? iso(t.createdAt) : null };
        }),
        meta: this.meta.meta(i),
      };
    });
  }
}
