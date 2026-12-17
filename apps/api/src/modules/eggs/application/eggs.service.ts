import type { PageWindow } from '../../../core/pagination';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { EggCollection as CollectionDto, EggCollectionInput, EggExitInput, EggLot as EggLotDto, EggStockSummary, FarmSettings, LayingDay } from '@guettgui/contracts';
import { addDays, closeLotOnSettingChange, eggAge, eggFreshness, eggLotCode, fertilityOf, isValidForIncubation, lotPeriodFor, lotSeqNumber, type LocalDate } from '@guettgui/domain';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { DomainEvents } from '../../../core/domain-events';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import { Prisma, type EggCollection, type EggMovementType } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { EggsView } from './eggs.view';

export interface EggLotDetail extends EggLotDto {
  collections: CollectionDto[];
  movements: Array<{ id: string; date: string; type: string; quantity: number; by: { id: string; name: string } }>;
}

@Injectable()
export class EggsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: EggsView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
    private readonly breeding: BreedingFacade,
  ) {}

  onModuleInit(): void {
    // R-P-2b : la durée des lots change → les lots ouverts se terminent la veille.
    this.events.on('farm.eggLotDaysChanged', (db, p) => this.closeOpenLots(db, p.farmId, p.effectiveFrom as LocalDate));
  }

  private async closeOpenLots(db: Db, farmId: string, from: LocalDate): Promise<void> {
    const lots = await db.eggLot.findMany({ where: { farmId, endDate: { gte: fromLocal(from) } } });
    for (const lot of lots) {
      const closed = closeLotOnSettingChange({ startDate: toLocal(lot.startDate), endDate: toLocal(lot.endDate), lotDays: lot.lotDays }, from);
      if (closed.endDate !== toLocal(lot.endDate)) await db.eggLot.update({ where: { id: lot.id }, data: { endDate: fromLocal(closed.endDate), ...touched() } });
    }
  }

  /** Collectes en stock : œufs disponibles et pas plus vieux que l'âge maximal de consommation. */
  async inStockRows(db: Db | PrismaService, today: LocalDate, settings: FarmSettings): Promise<EggCollection[]> {
    return db.eggCollection.findMany({
      where: { farmId: Context.farmId(), available: { gt: 0 }, collectedOn: { gte: fromLocal(addDays(today, -settings.tableEggMaxAgeDays)) } },
      orderBy: [{ collectedOn: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async collections(date: string | undefined, inStock: string | undefined): Promise<CollectionDto[]> {
    await this.meta.load();
    const today = await this.time.today();
    const settings = await this.breeding.settings();
    const rows = inStock
      ? await this.inStockRows(this.prisma, today, settings)
      : await this.prisma.eggCollection.findMany({ where: { farmId: Context.farmId(), ...(date ? { collectedOn: fromLocal(date) } : {}) }, orderBy: [{ collectedOn: 'desc' }, { createdAt: 'asc' }], take: 200 });
    return this.view.collections(this.prisma as unknown as Db, rows.slice(0, 200), today, settings);
  }

  async collect(i: EggCollectionInput): Promise<CollectionDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    if (i.date > today) unprocessable('VALIDATION_FAILED', 'La date ne peut pas être dans le futur');
    if (i.damaged > i.collected) unprocessable('VALIDATION_FAILED', 'Plus d’abîmés que d’œufs ramassés');
    return this.prisma.tx(async (db) => {
      const p = (await db.breederPool.findFirst({ where: { id: i.poolId, farmId } })) ?? notFound('Pool');
      // Sérialise le choix du lot et la création pour cette race dans l'élevage.
      const lockKey = farmId + ':egg-lot:' + p.breedId;
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
      const settings = await this.breeding.settings(db);
      const existing = await db.eggCollection.findFirst({ where: { farmId, poolId: p.id, collectedOn: fromLocal(i.date) } });
      if (existing) {
        // R-P-1 : une seule saisie par pool et par jour ; on la corrige (écriture conditionnelle).
        const used = existing.collected - existing.damaged - existing.available;
        const usable = i.collected - i.damaged;
        const n = await db.$executeRaw`
          UPDATE egg_collections
             SET available = available + (${usable}::int - (collected - damaged)), collected = ${i.collected}::int, damaged = ${i.damaged}::int,
                 updated_by = ${Context.userId()}::uuid, updated_at = now(), version = version + 1
           WHERE id = ${existing.id}::uuid AND farm_id = ${farmId}::uuid AND (collected - damaged - available) <= ${usable}::int`;
        if (n !== 1) conflict('INSUFFICIENT_AVAILABLE', `${used} œufs de cette collecte sont déjà utilisés`);
        await this.audit.log(db, {
          entityType: 'EggCollection', entityId: existing.id, summary: `a corrigé la ponte du pool ${p.breedId}`, route: '/oeufs', action: 'UPDATE',
          changes: [{ field: 'collected', before: existing.collected, after: i.collected }, { field: 'damaged', before: existing.damaged, after: i.damaged }],
        });
        const row = await db.eggCollection.findUniqueOrThrow({ where: { id: existing.id } });
        return (await this.view.collections(db, [row], today, settings))[0]!;
      }
      const day = fromLocal(i.date);
      const scope = { farmId, breedId: p.breedId };
      const current = await db.eggLot.findFirst({
        where: { ...scope, startDate: { lte: day }, endDate: { gte: day } },
        orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
      });
      let lotId = current?.id;
      if (!current) {
        const next = await db.eggLot.findFirst({
          where: { ...scope, startDate: { gt: day } },
          orderBy: { startDate: 'asc' },
          select: { startDate: true },
        });
        const breed = await this.breeding.breed(db, p.breedId);
        const { period } = lotPeriodFor(i.date, settings.eggLotDays);
        const endDate = next && toLocal(next.startDate) <= period.endDate
          ? addDays(toLocal(next.startDate), -1) : period.endDate;
        const key = 'eggLot:' + p.breedId;
        // Reprend aussi les numéros des lots ajoutés par un import.
        const existingMax = await db.eggLot.findMany({ where: { farmId, breedId: p.breedId }, select: { code: true } });
        const highest = existingMax.reduce((max, l) => Math.max(max, lotSeqNumber(l.code)), 0);
        if (highest) await this.seq.atLeast(db, key, highest);
        const n = await this.seq.next(db, key);
        const lot = await db.eggLot.create({
          data: { ...created(), code: eggLotCode(breed.shortCode, n),
            breedId: p.breedId, poolId: null, startDate: day, endDate: fromLocal(endDate), lotDays: period.lotDays },
        });
        lotId = lot.id;
      }
      const males = p.maleCount;
      const c = await db.eggCollection
        .create({
          data: { ...created(), collectedOn: fromLocal(i.date), poolId: p.id, breedId: p.breedId, eggLotId: lotId!, collected: i.collected, damaged: i.damaged, available: i.collected - i.damaged, fertility: fertilityOf(males), notes: i.notes ?? null },
        })
        .catch((e: unknown) => {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') conflict('DUPLICATE_COLLECTION', 'La ponte de ce pool est déjà saisie pour ce jour');
          throw e;
        });
      await this.audit.log(db, { entityType: 'EggCollection', entityId: c.id, summary: `a saisi la ponte du pool ${p.breedId} (${i.collected} œufs)`, route: '/oeufs' });
      return (await this.view.collections(db, [c], today, settings))[0]!;
    });
  }

  async stock(): Promise<EggStockSummary> {
    const today = await this.time.today();
    const s = await this.breeding.settings();
    const st = await this.inStockRows(this.prisma, today, s);
    const breeds = await this.breeding.breeds();
    const sumOf = (f: (c: EggCollection) => boolean) => st.filter(f).reduce((a, c) => a + c.available, 0);
    const hatchable = (c: EggCollection) => isValidForIncubation(toLocal(c.collectedOn), today, c.fertility, s);
    return {
      total: sumOf(() => true),
      hatchable: sumOf(hatchable),
      table: sumOf((c) => !hatchable(c)),
      soon: sumOf((c) => hatchable(c) && eggFreshness(eggAge(toLocal(c.collectedOn), today), s) === 'SOON'),
      expired: sumOf((c) => c.fertility === 'FERTILE_EXPECTED' && !hatchable(c)),
      byBreed: breeds.map((b) => ({ breedId: b.id, hatchable: sumOf((c) => c.breedId === b.id && hatchable(c)), table: sumOf((c) => c.breedId === b.id && !hatchable(c)) })),
    };
  }

  async laying(daysParam: string | undefined): Promise<LayingDay[]> {
    const days = Math.max(1, Math.min(366, Number(daysParam ?? 14) || 14));
    const today = await this.time.today();
    const breeds = await this.breeding.breeds();
    const sums = await this.prisma.eggCollection.groupBy({
      by: ['collectedOn', 'breedId'],
      where: { farmId: Context.farmId(), collectedOn: { gte: fromLocal(addDays(today, -(days - 1))), lte: fromLocal(today) } },
      _sum: { collected: true },
    });
    const out: LayingDay[] = [];
    for (let k = days - 1; k >= 0; k--) {
      const d = addDays(today, -k);
      for (const b of breeds) out.push({ date: d, breedId: b.id, collected: sums.find((x) => toLocal(x.collectedOn) === d && x.breedId === b.id)?._sum.collected ?? 0 });
    }
    return out;
  }

  async eggLots(window?: PageWindow): Promise<EggLotDto[]> {
    await this.meta.load();
    const [rows, today, settings] = await Promise.all([
      this.prisma.eggLot.findMany({ where: { farmId: Context.farmId() }, orderBy: [{ startDate: 'desc' }, { id: 'desc' }], ...window }),
      this.time.today(),
      this.breeding.settings(),
    ]);
    return this.view.eggLots(this.prisma as unknown as Db, rows, today, settings);
  }

  async eggLot(id: string): Promise<EggLotDetail> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    const l = (await this.prisma.eggLot.findFirst({ where: { id, farmId } })) ?? notFound('Lot d’œufs');
    const db = this.prisma as unknown as Db;
    const cs = await this.prisma.eggCollection.findMany({ where: { farmId, eggLotId: l.id }, orderBy: { collectedOn: 'asc' } });
    const movements = await this.prisma.eggMovement.findMany({ where: { farmId, collectionId: { in: cs.map((c) => c.id) } }, orderBy: { createdAt: 'asc' } });
    const [dto] = await this.view.eggLots(db, [l], today, await this.breeding.settings());
    return {
      ...dto!,
      collections: await this.view.collections(db, cs, today, await this.breeding.settings()),
      movements: movements.map((m) => ({ id: m.id, date: toLocal(m.date), type: m.type, quantity: m.quantity, by: this.meta.actor(m.createdBy) })),
    };
  }

  /** Décrément conditionnel du disponible d'une collecte + mouvement de stock (jamais lire-puis-écrire). */
  async take(db: Db, collectionId: string, quantity: number, m: { date: string; type: EggMovementType; refId?: string | null; reason?: string | null }, message: string): Promise<void> {
    const farmId = Context.farmId();
    const r = await db.eggCollection.updateMany({ where: { id: collectionId, farmId, available: { gte: quantity } }, data: { available: { decrement: quantity }, ...touched() } });
    if (r.count !== 1) conflict('INSUFFICIENT_AVAILABLE', message);
    await db.eggMovement.create({ data: { ...created(), collectionId, date: fromLocal(m.date), type: m.type, quantity, refId: m.refId ?? null, reason: m.reason ?? null } });
  }

  async exit(i: EggExitInput): Promise<{ ok: true }> {
    const farmId = Context.farmId();
    await this.prisma.tx(async (db) => {
      for (const it of i.items) {
        (await db.eggCollection.findFirst({ where: { id: it.collectionId, farmId }, select: { id: true } })) ?? notFound('Collecte');
        await this.take(db, it.collectionId, it.quantity, { date: i.date, type: i.type, reason: i.reason ?? null }, 'Plus assez d’œufs dans cette collecte');
      }
      const n = i.items.reduce((a, x) => a + x.quantity, 0);
      await this.audit.log(db, { entityType: 'EggStockMovement', entityId: i.items[0]!.collectionId, summary: `a sorti ${n} œufs du stock`, route: '/oeufs', action: 'ACTION', reason: i.reason ?? null });
    });
    return { ok: true };
  }
}
