import type { PageWindow } from '../../../core/pagination';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { CloseLotInput, DeathInput, Housing as HousingDto, RearingLot as LotDto, TransferInput, UpdateHousingInput } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { DomainEvents } from '../../../core/domain-events';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import type { LotEventType, RearingLot } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { HatcheryFacade } from '../../hatchery/facade';
import { HealthFacade } from '../../health/facade';
import { FlockPorts } from './flock.ports';
import { FlockView } from './flock.view';

export interface HousingInput {
  name: string;
  kind: 'BROODER' | 'GROWER' | 'BREEDERS' | 'ISOLATION';
  capacity: number;
}

@Injectable()
export class FlockService implements OnModuleInit {
  private readonly log = new Logger('Flock');

  constructor(
    private readonly prisma: PrismaService,
    private readonly view: FlockView,
    private readonly ports: FlockPorts,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
    private readonly breeding: BreedingFacade,
    private readonly hatchery: HatcheryFacade,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit(): void {
    // Poussins sortis par chargement : lus dans nos événements de lot (le couvoir ne lit pas nos tables).
    this.hatchery.registerTransferredCounter(async (db, batchIds) => {
      const rows = await db.lotEvent.groupBy({ by: ['batchId'], where: { farmId: Context.farmId(), type: 'TRANSFER_IN', batchId: { in: batchIds } }, _sum: { quantity: true } });
      return new Map(rows.map((r) => [r.batchId!, r._sum.quantity ?? 0]));
    });
    // Épisodes de santé en cours : lus par la façade santé si le module est chargé (pas d'import de module = pas de cycle).
    try {
      const health = this.moduleRef.get(HealthFacade, { strict: false });
      this.ports.ongoingEpisodes = (lotIds) => health.lotsWithOpenEpisode(lotIds);
    } catch {
      this.log.warn('Module santé absent : alerte santé des lots calculée sur la mortalité seule');
    }
  }

  private get db(): Db {
    return this.prisma as unknown as Db;
  }

  async lotDto(db: Db, id: string, today?: LocalDate): Promise<LotDto> {
    const row = (await db.rearingLot.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Lot');
    return this.view.lot(db, row, today ?? (await this.time.today()));
  }

  /** Verrouille le bâtiment pour la durée de la transaction (contrôle de places sans course). */
  private async lockHousing(db: Db, id: string) {
    const farmId = Context.farmId();
    await db.$queryRaw`SELECT id FROM housings WHERE id = ${id}::uuid AND farm_id = ${farmId}::uuid FOR UPDATE`;
    const h = (await db.housing.findFirst({ where: { id, farmId } })) ?? notFound('Bâtiment');
    const occupied = (await this.view.occupancy(db, [h.id])).get(h.id) ?? 0;
    return { ...h, occupied, free: Math.max(0, h.capacity - occupied) };
  }

  // ---------------- Bâtiments ----------------

  async housings(): Promise<HousingDto[]> {
    await this.meta.load();
    const rows = await this.prisma.housing.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return this.view.housings(this.db, rows);
  }

  async createHousing(i: HousingInput): Promise<HousingDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const h = await db.housing.create({ data: { ...created(), name: i.name, kind: i.kind, capacity: i.capacity } });
      await this.audit.log(db, { entityType: 'Housing', entityId: h.id, summary: `a ajouté ${h.name}`, route: '/parametres/batiments' });
      return (await this.view.housings(db, [h]))[0]!;
    });
  }

  async updateHousing(id: string, i: UpdateHousingInput): Promise<HousingDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const h = await this.lockHousing(db, id);
      if (i.capacity !== undefined && i.capacity < h.occupied) {
        conflict('CAPACITY_TOO_SMALL', `Capacité inférieure aux ${h.occupied} animaux présents`);
      }
      const updated = await db.housing.update({
        where: { id: h.id },
        data: { ...touched(), ...(i.name && { name: i.name }), ...(i.kind && { kind: i.kind }), ...(i.capacity !== undefined && { capacity: i.capacity }), ...(i.inMaintenance !== undefined && { inMaintenance: i.inMaintenance }) },
      });
      await this.audit.log(db, { entityType: 'Housing', entityId: h.id, summary: `a modifié ${updated.name}`, route: '/parametres/batiments' });
      return (await this.view.housings(db, [updated]))[0]!;
    });
  }

  async deleteHousing(id: string): Promise<void> {
    return this.prisma.tx(async (db) => {
      const h = await this.lockHousing(db, id);
      if (h.occupied > 0) conflict('HOUSING_OCCUPIED', `${h.name} contient encore ${h.occupied} animaux`);
      await db.housing.delete({ where: { id: h.id } });
      await this.audit.log(db, { entityType: 'Housing', entityId: h.id, summary: `a supprimé ${h.name}`, route: '/parametres/batiments' });
    });
  }

  // ---------------- Sortie des poussins ----------------

  async transfer(i: TransferInput): Promise<LotDto> {
    await this.meta.load();
    if (i.vaccinate && !i.vaccineName?.trim()) unprocessable('VALIDATION_FAILED', 'Indiquez le vaccin fait à la sortie');
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      const qty = i.sources.reduce((a, x) => a + x.quantity, 0);
      const perBatch = new Map<string, number>();
      for (const s of i.sources) perBatch.set(s.batchId, (perBatch.get(s.batchId) ?? 0) + s.quantity);
      const taken = new Map<string, { breedId: string; firstHatchOn: LocalDate | null }>();
      for (const [batchId, q] of perBatch) taken.set(batchId, await this.hatchery.takeChicks(db, batchId, q));
      const breeds = new Set([...taken.values()].map((t) => t.breedId));
      if (breeds.size > 1) unprocessable('VALIDATION_FAILED', 'Un lot ne mélange pas les races');
      const breedId = [...breeds][0]!;
      // R-L-3 : date d'éclosion du lot = première éclosion de ses chargements.
      const firstHatch = [...taken.values()].map((t) => t.firstHatchOn).filter((d): d is LocalDate => !!d).sort()[0] ?? (i.date as LocalDate);
      let lot: RearingLot;
      if (i.target.kind === 'NEW') {
        const housing = await this.lockHousing(db, i.target.housingId);
        if (housing.free < qty) conflict('CAPACITY_EXCEEDED', `${housing.name} n’a que ${housing.free} places`);
        const breed = await this.breeding.breed(db, breedId);
        const hatchedOn = firstHatch;
        const n = await this.seq.next(db, `rearingLot:${breedId}`);
        lot = await db.rearingLot.create({
          data: { ...created(), code: `P-${breed.shortCode}-${i.date.slice(0, 4)}-${String(n).padStart(3, '0')}`, breedId, hatchedOn: fromLocal(hatchedOn), housingId: housing.id, sex: 'MIXED', goal: 'MIXED', status: 'ACTIVE', initialCount: qty, currentCount: qty },
        });
      } else {
        const existing = (await db.rearingLot.findFirst({ where: { id: i.target.lotId, farmId } })) ?? notFound('Lot');
        if (existing.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Ce lot est terminé');
        if (existing.breedId !== breedId) unprocessable('VALIDATION_FAILED', 'Ce lot est d’une autre race');
        // R-L-2 : un lot ne reçoit que des sorties du même jour ; sinon, nouveau lot.
        const sameDay = await db.lotEvent.findFirst({ where: { farmId, lotId: existing.id, type: 'TRANSFER_IN', date: fromLocal(i.date) }, select: { id: true } });
        if (!sameDay) unprocessable('VALIDATION_FAILED', 'Ce lot n’a pas été formé ce jour-là : créez un nouveau lot');
        // R-L-7 : compléter un lot occupe aussi des places dans sa poussinière.
        if (existing.housingId) {
          const housing = await this.lockHousing(db, existing.housingId);
          if (housing.free < qty) conflict('CAPACITY_EXCEEDED', `${housing.name} n’a que ${housing.free} places`);
        }
        const earlier = firstHatch < toLocal(existing.hatchedOn) ? { hatchedOn: fromLocal(firstHatch) } : {};
        lot = await db.rearingLot.update({ where: { id: existing.id }, data: { initialCount: { increment: qty }, currentCount: { increment: qty }, ...earlier, ...touched() } });
      }
      for (const src of i.sources) await db.lotEvent.create({ data: { ...created(), lotId: lot.id, date: fromLocal(i.date), type: 'TRANSFER_IN', quantity: src.quantity, detail: null, batchId: src.batchId } });
      const vaccinatedWith = i.vaccinate ? i.vaccineName!.trim() : null;
      if (vaccinatedWith) await db.lotEvent.create({ data: { ...created(), lotId: lot.id, date: fromLocal(i.date), type: 'VACCINATION', quantity: qty, detail: vaccinatedWith, batchId: null } });
      // Le module santé note le vaccin fait et planifie les suivants (rien en dur ici).
      await this.events.emit(db, 'flock.chicksTransferred', { farmId, lotId: lot.id, hatchedOn: toLocal(lot.hatchedOn), date: i.date, quantity: qty, vaccinatedWith });
      await this.audit.log(db, { entityType: 'RearingLot', entityId: lot.id, summary: `a sorti ${qty} poussins vers ${lot.code}`, route: `/lots/${lot.id}`, action: 'ACTION' });
      return this.lotDto(db, lot.id, today);
    });
  }

  // ---------------- Lots d'élevage ----------------

  async historicalHatches(window?: PageWindow, breedId?: string): Promise<import('@guettgui/contracts').HistoricalHatch[]> {
    const rows = await this.prisma.historicalHatch.findMany({
      where: { farmId: Context.farmId(), ...(breedId ? { breedId } : {}) },
      orderBy: [{ hatchedOn: 'desc' }, { source: 'asc' }, { id: 'desc' }],
      ...window,
      select: { id: true, breedId: true, hatchedOn: true, source: true, hatched: true, deaths: true },
    });
    return rows.map((row) => ({ ...row, source: row.source || null, hatchedOn: toLocal(row.hatchedOn) }));
  }

  async lots(closed: string | undefined, window?: PageWindow, breedId?: string): Promise<LotDto[]> {
    await this.meta.load();
    const rows = await this.prisma.rearingLot.findMany({
      where: { farmId: Context.farmId(), status: closed ? 'CLOSED' : 'ACTIVE', ...(breedId ? { breedId } : {}) },
      orderBy: [{ hatchedOn: 'desc' }, { id: 'desc' }],
      ...window,
    });
    return (await this.view.lots(this.db, rows, await this.time.today())).sort((a, b) => a.ageDays - b.ageDays);
  }

  async lotSummary(breedId?: string) {
    const scope = { farmId: Context.farmId(), ...(breedId ? { breedId } : {}) };
    const [lots, hatches] = await Promise.all([
      this.prisma.rearingLot.findMany({ where: { ...scope, status: 'ACTIVE' }, select: { id: true, currentCount: true } }),
      this.prisma.historicalHatch.aggregate({ where: scope, _sum: { hatched: true } }),
    ]);
    const reserved = await this.ports.reserved(lots.map((lot) => lot.id));
    return { current: lots.reduce((sum, lot) => sum + lot.currentCount, 0),
      reserved: [...reserved.values()].reduce((sum, value) => sum + value, 0),
      historical: hatches._sum.hatched ?? 0 };
  }

  async lot(id: string): Promise<LotDto> {
    await this.meta.load();
    return this.lotDto(this.db, id);
  }

  private async activeLot(db: Db, id: string): Promise<RearingLot> {
    const l = (await db.rearingLot.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Lot');
    if (l.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Ce lot est terminé');
    return l;
  }

  /** Retire `q` sujets d'un lot actif par écriture conditionnelle ; le lot vidé se ferme. */
  async decrement(db: Db, lotId: string, q: number, date: string, type: LotEventType, detail: string | null): Promise<void> {
    const farmId = Context.farmId();
    const r = await db.rearingLot.updateMany({ where: { id: lotId, farmId, status: 'ACTIVE', currentCount: { gte: q } }, data: { currentCount: { decrement: q }, ...touched() } });
    if (r.count !== 1) {
      const l = (await db.rearingLot.findFirst({ where: { id: lotId, farmId } })) ?? notFound('Lot');
      if (l.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Ce lot est terminé');
      conflict('INSUFFICIENT_AVAILABLE', `Il n’y a que ${l.currentCount} sujets dans ce lot`);
    }
    await db.lotEvent.create({ data: { ...created(), lotId, date: fromLocal(date), type, quantity: q, detail, batchId: null } });
    await db.rearingLot.updateMany({ where: { id: lotId, farmId, status: 'ACTIVE', currentCount: 0 }, data: { status: 'CLOSED' } });
  }

  async closeLot(id: string, i: CloseLotInput): Promise<LotDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      if (l.currentCount > 0) {
        const type = i.remainderFate === 'SOLD' ? 'SALE' : i.remainderFate === 'DEAD' ? 'DEATH' : 'CULL';
        await this.decrement(db, l.id, l.currentCount, i.date, type, i.reason ?? null);
      } else {
        await db.rearingLot.updateMany({ where: { id: l.id, farmId }, data: { status: 'CLOSED', ...touched() } });
      }
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a clôturé ${l.code}`, route: `/lots/${l.id}`, action: 'ACTION', reason: i.reason ?? null });
      return this.lotDto(db, l.id);
    });
  }

  async death(id: string, i: DeathInput): Promise<LotDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      await this.decrement(db, l.id, i.quantity, i.date, 'DEATH', i.cause ?? null);
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a noté ${i.quantity} décès dans ${l.code}`, route: `/lots/${l.id}`, action: 'ACTION', reason: i.cause ?? null });
      return this.lotDto(db, l.id);
    });
  }

  async move(id: string, i: { date: string; housingId: string }): Promise<LotDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      const h = await this.lockHousing(db, i.housingId);
      if (h.free < l.currentCount) conflict('CAPACITY_EXCEEDED', `${h.name} n’a que ${h.free} places`);
      await db.rearingLot.update({ where: { id: l.id }, data: { housingId: h.id, ...touched() } });
      await db.lotEvent.create({ data: { ...created(), lotId: l.id, date: fromLocal(i.date), type: 'MOVE', quantity: 0, detail: h.name, batchId: null } });
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a déplacé ${l.code} vers ${h.name}`, route: `/lots/${l.id}`, action: 'ACTION' });
      return this.lotDto(db, l.id);
    });
  }

  async adjust(id: string, i: { date: string; delta: number; reason: string }): Promise<LotDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      const r = await db.rearingLot.updateMany({
        where: { id: l.id, farmId, status: 'ACTIVE', ...(i.delta < 0 ? { currentCount: { gte: -i.delta } } : {}) },
        data: { currentCount: { increment: i.delta }, ...touched() },
      });
      if (r.count !== 1) conflict('INSUFFICIENT_AVAILABLE', 'L’effectif ne peut pas être négatif');
      await db.lotEvent.create({ data: { ...created(), lotId: l.id, date: fromLocal(i.date), type: 'ADJUSTMENT', quantity: i.delta, detail: i.reason, batchId: null } });
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a corrigé l’effectif de ${l.code} (${i.delta > 0 ? '+' : ''}${i.delta})`, route: `/lots/${l.id}`, action: 'UPDATE', reason: i.reason });
      return this.lotDto(db, l.id);
    });
  }

  async split(id: string, i: { date: string; males: number; females: number }): Promise<LotDto[]> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      if (i.males + i.females > l.currentCount) conflict('INSUFFICIENT_AVAILABLE', `Le lot n’a que ${l.currentCount} sujets`);
      const children: string[] = [];
      for (const [sex, q] of [['MALE', i.males], ['FEMALE', i.females]] as const) {
        if (!q) continue;
        await this.decrement(db, l.id, q, i.date, 'SPLIT_OUT', sex);
        const base = `${l.code}-${sex === 'MALE' ? 'M' : 'F'}`;
        let code = base;
        for (let n = 2; await db.rearingLot.findFirst({ where: { farmId, code }, select: { id: true } }); n++) code = `${base}${n}`;
        const child = await db.rearingLot.create({
          data: { ...created(), code, breedId: l.breedId, hatchedOn: l.hatchedOn, housingId: l.housingId, sex, goal: l.goal, status: 'ACTIVE', parentId: l.id, initialCount: q, currentCount: q },
        });
        await db.lotEvent.create({ data: { ...created(), lotId: child.id, date: fromLocal(i.date), type: 'SPLIT_IN', quantity: q, detail: l.code, batchId: null } });
        children.push(child.id);
      }
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a séparé ${l.code} par sexe`, route: `/lots/${l.id}`, action: 'ACTION' });
      const rows = await db.rearingLot.findMany({ where: { farmId, id: { in: children } }, orderBy: { createdAt: 'asc' } });
      return this.view.lots(db, rows, await this.time.today());
    });
  }

  async promote(id: string, i: { date: string; males: number; females: number }): Promise<LotDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      const total = i.males + i.females;
      if (total > l.currentCount) conflict('INSUFFICIENT_AVAILABLE', `Le lot n'a que ${l.currentCount} sujets`);
      await this.decrement(db, l.id, total, i.date, 'PROMOTION', `${i.males}♂ ${i.females}♀`);
      await this.breeding.addToPool(db, l.breedId, i.males, i.females, i.date as LocalDate, l.id);
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a promu ${total} sujets de ${l.code} vers les reproducteurs (${i.males}♂ ${i.females}♀)`, route: `/lots/${l.id}`, action: 'ACTION' });
      return this.lotDto(db, l.id);
    });
  }

  async weighing(id: string, i: { date: string; sampleSize: number; totalGrams: number }): Promise<LotDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const l = await this.activeLot(db, id);
      await db.weighing.create({ data: { ...created(), lotId: l.id, date: fromLocal(i.date), sampleSize: i.sampleSize, totalGrams: i.totalGrams } });
      await db.lotEvent.create({ data: { ...created(), lotId: l.id, date: fromLocal(i.date), type: 'ADJUSTMENT', quantity: 0, detail: `Pesée : ${Math.round(i.totalGrams / i.sampleSize)} g en moyenne`, batchId: null } });
      await this.audit.log(db, { entityType: 'RearingLot', entityId: l.id, summary: `a pesé ${l.code}`, route: `/lots/${l.id}`, action: 'ACTION' });
      return this.lotDto(db, l.id);
    });
  }
}
