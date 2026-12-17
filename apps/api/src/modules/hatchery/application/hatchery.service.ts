import type { PageWindow } from '../../../core/pagination';
import { Injectable } from '@nestjs/common';
import type {
  CandlingInput, CloseBatchInput, HatchInput, IncubationBatch as BatchDto, Incubator as IncubatorDto, IncubatorInput, LoadBatchInput, LoadProposal, RemovalInput, TurningInput,
} from '@guettgui/contracts';
import { batchCalendar, checkCandling, checkLoad, diffDays, eggFreshness, isValidForIncubation, placesFreedByCandling, proposeFifo, type LocalDate } from '@guettgui/domain';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { DomainError, conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { abilityFor } from '../../../core/policies';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import { Prisma } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { EggsFacade } from '../../eggs/facade';
import { BATCH_INCLUDE, countsOf, HatcheryView, OPEN_STATUSES, paramsOf, type BatchFull } from './hatchery.view';

@Injectable()
export class HatcheryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: HatcheryView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
    private readonly breeding: BreedingFacade,
    private readonly eggs: EggsFacade,
  ) {}

  private get db(): Db {
    return this.prisma as unknown as Db;
  }

  private async incubatorRow(db: Db, id: string) {
    return (await db.incubator.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Couveuse');
  }

  async incubatorDto(db: Db, id: string, today?: LocalDate): Promise<IncubatorDto> {
    const row = await this.incubatorRow(db, id);
    return (await this.view.incubators(db, [row], today ?? (await this.time.today())))[0]!;
  }

  async batchDto(db: Db, id: string, today?: LocalDate): Promise<BatchDto> {
    const b = (await db.incubationBatch.findFirst({ where: { id, farmId: Context.farmId() }, include: BATCH_INCLUDE })) ?? notFound('Chargement');
    return (await this.view.batches(db, [b], today ?? (await this.time.today())))[0]!;
  }

  // ---------------- Couveuses ----------------

  async incubators(): Promise<IncubatorDto[]> {
    await this.meta.load();
    const rows = await this.prisma.incubator.findMany({ where: { farmId: Context.farmId(), status: { not: 'OUT_OF_SERVICE' } }, orderBy: { createdAt: 'asc' } });
    return this.view.incubators(this.db, rows, await this.time.today());
  }

  async incubator(id: string): Promise<IncubatorDto & { batches: BatchDto[] }> {
    await this.meta.load();
    const today = await this.time.today();
    const dto = await this.incubatorDto(this.db, id, today);
    const rows = await this.prisma.incubationBatch.findMany({ where: { farmId: Context.farmId(), incubatorId: id }, include: BATCH_INCLUDE, orderBy: { number: 'desc' } });
    return { ...dto, batches: await this.view.batches(this.db, rows, today) };
  }

  async createIncubator(i: IncubatorInput): Promise<IncubatorDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const inc = await db.incubator.create({ data: { ...created(), name: i.name, type: i.type, capacity: i.capacity, turnsPerDay: i.type === 'MANUAL' ? i.turnsPerDay : 0, status: 'ACTIVE', present: 0 } });
      await this.audit.log(db, { entityType: 'Incubator', entityId: inc.id, summary: `a ajouté ${inc.name}`, route: `/couveuses/${inc.id}` });
      return this.incubatorDto(db, inc.id);
    });
  }

  /** `keys` : champs réellement envoyés (le défaut de `turnsPerDay` ne doit pas écraser la valeur). */
  async updateIncubator(id: string, i: Partial<IncubatorInput>, keys: string[]): Promise<IncubatorDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const inc = await this.incubatorRow(db, id);
      checkVersion(inc);
      const data: Prisma.IncubatorUpdateManyMutationInput = {};
      if (i.name !== undefined) data.name = i.name;
      if (i.type !== undefined) data.type = i.type;
      if (i.capacity !== undefined) data.capacity = i.capacity;
      if (i.turnsPerDay !== undefined && keys.includes('turnsPerDay')) data.turnsPerDay = i.turnsPerDay;
      // Écriture conditionnelle : la capacité ne descend pas sous les œufs présents.
      const r = await db.incubator.updateMany({ where: { id: inc.id, farmId, ...(i.capacity !== undefined ? { present: { lte: i.capacity } } : {}) }, data: { ...data, ...touched() } });
      if (r.count !== 1) {
        const occupied = (await this.incubatorDto(db, inc.id)).occupied;
        conflict('CAPACITY_EXCEEDED', `Il y a déjà ${occupied} œufs dedans`);
      }
      await this.audit.log(db, { entityType: 'Incubator', entityId: inc.id, summary: `a modifié ${i.name ?? inc.name}`, route: `/couveuses/${inc.id}`, action: 'UPDATE' });
      return this.incubatorDto(db, inc.id);
    });
  }

  async setStatus(id: string, status: 'ACTIVE' | 'MAINTENANCE' | 'OUT_OF_SERVICE', reason?: string): Promise<IncubatorDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    // R-I-9 : maintenance seulement vide, ou avec motif d'un administrateur (journalisé).
    const override = status === 'MAINTENANCE' && !!reason && Context.get().role === 'ADMIN';
    return this.prisma.tx(async (db) => {
      const inc = await this.incubatorRow(db, id);
      const r = await db.incubator.updateMany({ where: { id: inc.id, farmId, ...(status !== 'ACTIVE' && !override ? { present: 0 } : {}) }, data: { status, ...touched() } });
      if (r.count !== 1) conflict('VALIDATION_FAILED', status === 'MAINTENANCE' ? 'Videz la couveuse ou indiquez un motif (administrateur)' : 'Videz la couveuse avant de la mettre hors service');
      await this.audit.log(db, {
        entityType: 'Incubator', entityId: inc.id, summary: `a passé ${inc.name} en ${status === 'ACTIVE' ? 'service' : 'maintenance'}`, route: `/couveuses/${inc.id}`, action: 'UPDATE',
        reason: override ? reason : null, changes: [{ field: 'status', before: inc.status, after: status }],
      });
      return this.incubatorDto(db, inc.id);
    });
  }

  async turning(id: string, i: TurningInput): Promise<IncubatorDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const inc = await this.incubatorRow(db, id);
      // Retournement idempotent : une seule coche par couveuse, jour et créneau.
      const inserted = await db.$executeRaw`
        INSERT INTO turning_checks (id, farm_id, incubator_id, date, slot, created_by, updated_by)
        VALUES (gen_random_uuid(), ${farmId}::uuid, ${inc.id}::uuid, ${i.date}::date, ${i.time}, ${Context.userId()}::uuid, ${Context.userId()}::uuid)
        ON CONFLICT (incubator_id, date, slot) DO NOTHING`;
      if (inserted === 1) await this.audit.log(db, { entityType: 'TurningCheck', entityId: inc.id, summary: `a retourné les œufs (${inc.name})`, route: '/couveuses', action: 'ACTION' });
      return this.incubatorDto(db, inc.id);
    });
  }

  async loadProposal(id: string, breedIdParam: string | undefined): Promise<LoadProposal> {
    await this.meta.load();
    const today = await this.time.today();
    const inc = await this.incubatorDto(this.db, id, today);
    const breedId = breedIdParam ?? (await this.breeding.breeds())[0]?.id ?? '';
    const breed = await this.breeding.breed(this.prisma, breedId);
    const s = await this.breeding.settings();
    const stock = await this.eggs.hatchingCandidates(breed.id);
    const valid = stock.filter((c) => isValidForIncubation(c.date, today, c.fertility, s));
    const total = valid.reduce((a, c) => a + c.available, 0);
    const { allocations } = proposeFifo(valid.map((c) => ({ id: c.id, collectedOn: c.date, available: c.available, fertility: c.fertility })), Math.min(inc.free, total), today, () => true);
    const cal = batchCalendar(today, breed.params);
    return {
      breedId: breed.id,
      free: inc.free,
      rows: valid
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map((c) => ({ collectionId: c.id, date: c.date, available: c.available, ageDays: c.ageDays, freshness: eggFreshness(c.ageDays, s), proposed: allocations.find((x) => x.collectionId === c.id)?.quantity ?? 0, lotCode: c.lotCode })),
      tooOld: stock.filter((c) => !isValidForIncubation(c.date, today, c.fertility, s) && c.ageDays <= s.tableEggMaxAgeDays).map((c) => ({ date: c.date, available: c.available })),
      calendarIfToday: { loadedOn: cal.loadedOn, candlingOn: cal.candlingOn, hatchStartOn: cal.hatchStartOn, transferOn: cal.transferOn, closeOn: cal.closeOn },
    };
  }

  async load(id: string, i: LoadBatchInput): Promise<BatchDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const role = Context.get().role;
    const override = !!i.overrideReason && !!role && abilityFor(role).can('force', 'ForceCapacity');
    if (i.date > (await this.time.today())) unprocessable('VALIDATION_FAILED', 'La date ne peut pas être dans le futur');
    return this.prisma.tx(async (db) => {
      const inc = await this.incubatorRow(db, id);
      const breed = await this.breeding.breed(db, i.breedId);
      const qty = i.sources.reduce((a, x) => a + x.quantity, 0);
      const refusal = checkLoad({ capacity: inc.capacity, occupied: inc.present, quantity: qty, incubatorActive: inc.status === 'ACTIVE', adminOverride: override });
      if (refusal === 'CAPACITY_EXCEEDED') conflict('CAPACITY_EXCEEDED', `Il ne reste que ${Math.max(0, inc.capacity - inc.present)} places`);
      if (refusal) conflict('VALIDATION_FAILED', 'Couveuse indisponible');
      // Écriture conditionnelle des places (R-I-2) ; le forçage administrateur lève seulement la limite de capacité.
      const n = override
        ? await db.$executeRaw`UPDATE incubators SET present = present + ${qty}::int, version = version + 1, updated_at = now(), updated_by = ${Context.userId()}::uuid
                                WHERE id = ${inc.id}::uuid AND farm_id = ${farmId}::uuid AND status = 'ACTIVE'`
        : await db.$executeRaw`UPDATE incubators SET present = present + ${qty}::int, version = version + 1, updated_at = now(), updated_by = ${Context.userId()}::uuid
                                WHERE id = ${inc.id}::uuid AND farm_id = ${farmId}::uuid AND status = 'ACTIVE' AND present + ${qty}::int <= capacity`;
      if (n !== 1) {
        const now = await this.incubatorRow(db, id);
        if (now.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Couveuse indisponible');
        conflict('CAPACITY_EXCEEDED', `Il ne reste que ${Math.max(0, now.capacity - now.present)} places`);
      }
      const b = await db.incubationBatch.create({
        data: { ...created(), number: await this.seq.next(db, 'batch'), incubatorId: inc.id, breedId: breed.id, loadedOn: fromLocal(i.date), params: { ...breed.params }, quantity: qty, present: qty, status: 'INCUBATING', overrideReason: i.overrideReason ?? null },
      });
      for (const src of i.sources) {
        const { ageDays } = await this.eggs.takeForIncubation(db, { collectionId: src.collectionId, quantity: src.quantity, breedId: breed.id, date: i.date as LocalDate, batchId: b.id });
        await db.batchSource.create({ data: { farmId, batchId: b.id, collectionId: src.collectionId, quantity: src.quantity, ageDays } });
      }
      await this.audit.log(db, { entityType: 'IncubationBatch', entityId: b.id, summary: `a chargé ${qty} œufs dans ${inc.name}`, route: `/chargements/${b.id}`, action: 'CREATE', reason: i.overrideReason ?? null });
      return this.batchDto(db, b.id);
    });
  }

  // ---------------- Chargements ----------------

  async batches(open: string | undefined, window?: PageWindow): Promise<BatchDto[]> {
    await this.meta.load();
    const rows = await this.prisma.incubationBatch.findMany({
      where: { farmId: Context.farmId(), ...(open ? { status: { in: [...OPEN_STATUSES] } } : {}) },
      include: BATCH_INCLUDE,
      orderBy: [{ number: 'desc' }, { id: 'desc' }],
      ...window,
    });
    return this.view.batches(this.db, rows, await this.time.today());
  }

  async batch(id: string): Promise<BatchDto> {
    await this.meta.load();
    return this.batchDto(this.db, id);
  }

  /**
   * Décrément conditionnel des œufs présents d'un chargement ouvert (verrouille la ligne pour la suite
   * de la transaction). 0 ligne ⇒ chargement clôturé (409 BATCH_CLOSED) ou pas assez d'œufs (`onShort`).
   */
  private async takeFromBatch(db: Db, id: string, decrement: number, atLeast: number, onShort: () => never, extra: Prisma.IncubationBatchUpdateManyMutationInput = {}): Promise<BatchFull> {
    const farmId = Context.farmId();
    const r = await db.incubationBatch.updateMany({
      where: { id, farmId, status: { in: [...OPEN_STATUSES] }, present: { gte: Math.max(atLeast, decrement) } },
      data: { present: { decrement }, ...touched(), ...extra },
    });
    const b = (await db.incubationBatch.findFirst({ where: { id, farmId }, include: BATCH_INCLUDE })) ?? notFound('Chargement');
    if (r.count !== 1) {
      if (b.status === 'CLOSED' || b.status === 'CANCELLED') conflict('BATCH_CLOSED', 'Ce chargement est clôturé');
      onShort();
    }
    return b;
  }

  /** Les places de la couveuse se libèrent (retraits, clôture, sortie des poussins). */
  async freePlaces(db: Db, incubatorId: string, quantity: number): Promise<void> {
    if (quantity <= 0) return;
    const r = await db.incubator.updateMany({ where: { id: incubatorId, farmId: Context.farmId(), present: { gte: quantity } }, data: { present: { decrement: quantity } } });
    if (r.count !== 1) conflict('INSUFFICIENT_AVAILABLE', 'Occupation de la couveuse incohérente');
  }

  private async openBatch(db: Db, id: string): Promise<BatchFull> {
    const b = (await db.incubationBatch.findFirst({ where: { id, farmId: Context.farmId() }, include: BATCH_INCLUDE })) ?? notFound('Chargement');
    if (b.status === 'CLOSED' || b.status === 'CANCELLED') conflict('BATCH_CLOSED', 'Ce chargement est clôturé');
    return b;
  }

  async candling(id: string, i: CandlingInput): Promise<BatchDto & { freed: number }> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const before = await this.openBatch(db, id);
      if (i.date < batchCalendar(toLocal(before.loadedOn), paramsOf(before)).candlingOn) {
        unprocessable('VALIDATION_FAILED', 'Le mirage ne peut pas être enregistré avant la date prévue');
      }
      const present = before.present;
      const err = checkCandling(i, present);
      if (err) unprocessable('VALIDATION_FAILED', err === 'SUM_MISMATCH' ? 'Le total ne correspond pas' : `Il n’y a que ${present} œufs`);
      const out = i.clear + i.dead;
      const b = await this.takeFromBatch(db, id, out, i.examined, () => unprocessable('VALIDATION_FAILED', `Il n’y a que ${present} œufs`));
      await db.candling.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), examined: i.examined, fertile: i.fertile, clear: i.clear, dead: i.dead, doubtful: i.doubtful } });
      const day = diffDays(i.date, toLocal(b.loadedOn));
      if (i.clear) await db.eggRemoval.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), day, quantity: i.clear, reason: 'INFERTILE', note: null, atClose: false } });
      if (i.dead) await db.eggRemoval.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), day, quantity: i.dead, reason: 'EARLY_DEATH', note: null, atClose: false } });
      await this.freePlaces(db, b.incubatorId, out);
      await this.audit.log(db, { entityType: 'Candling', entityId: b.id, summary: `a miré le n° ${b.number} : ${i.fertile} fécondés sur ${i.examined}`, route: `/chargements/${b.id}` });
      return { ...(await this.batchDto(db, b.id)), freed: placesFreedByCandling(i) };
    });
  }

  async removal(id: string, i: RemovalInput): Promise<BatchDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const b = await this.takeFromBatch(db, id, i.quantity, i.quantity, () => conflict('INSUFFICIENT_AVAILABLE', 'Pas autant d’œufs dans ce chargement'));
      await db.eggRemoval.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), day: diffDays(i.date, toLocal(b.loadedOn)), quantity: i.quantity, reason: i.reason, note: i.note ?? null, atClose: false } });
      await this.freePlaces(db, b.incubatorId, i.quantity);
      await this.audit.log(db, { entityType: 'IncubationRemoval', entityId: b.id, summary: `a retiré ${i.quantity} œufs du n° ${b.number}`, route: `/chargements/${b.id}`, action: 'ACTION' });
      return this.batchDto(db, b.id);
    });
  }

  async hatch(id: string, i: HatchInput): Promise<BatchDto> {
    await this.meta.load();
    const total = i.alive + i.weak + i.deadAtHatch;
    return this.prisma.tx(async (db) => {
      await this.openBatch(db, id);
      if (total === 0) unprocessable('VALIDATION_FAILED', 'Indiquez au moins un poussin');
      // Les poussins restent dans la couveuse jusqu'à leur sortie : les places ne se libèrent pas ici.
      const b = await this.takeFromBatch(db, id, total, total, () => conflict('INSUFFICIENT_AVAILABLE', 'Plus d’éclosions que d’œufs présents'), { status: 'HATCHING' });
      await db.hatchRecord.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), alive: i.alive, weak: i.weak, deadAtHatch: i.deadAtHatch } });
      await this.audit.log(db, { entityType: 'Hatch', entityId: b.id, summary: `a noté ${i.alive + i.weak} éclosions (n° ${b.number})`, route: `/chargements/${b.id}` });
      return this.batchDto(db, b.id);
    });
  }

  async close(id: string, i: CloseBatchInput): Promise<BatchDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      // Verrou de la ligne d'abord : les comptes lus ensuite ne bougent plus.
      const lock = await db.incubationBatch.updateMany({ where: { id, farmId, status: { in: [...OPEN_STATUSES] } }, data: touched() });
      const b = (await db.incubationBatch.findFirst({ where: { id, farmId }, include: BATCH_INCLUDE })) ?? notFound('Chargement');
      if (lock.count !== 1) conflict('BATCH_CLOSED', 'Ce chargement est clôturé');
      const k = countsOf(b, (await this.view.transferred(db, [b.id])).get(b.id) ?? 0);
      const assigned = i.breakdown.reduce((a, x) => a + x.quantity, 0);
      if (assigned !== k.present) unprocessable('VALIDATION_FAILED', `Répartissez les ${k.present} œufs restants`);
      if (k.ready > 0) conflict('VALIDATION_FAILED', `Sortez d’abord les ${k.ready} poussins`);
      if (i.date < batchCalendar(toLocal(b.loadedOn), paramsOf(b)).closeOn && !i.earlyReason) unprocessable('VALIDATION_FAILED', 'Indiquez pourquoi vous clôturez plus tôt');
      const occupied = k.loaded - k.removed - k.transferred;
      for (const x of i.breakdown) {
        await db.eggRemoval.create({ data: { ...created(), batchId: b.id, date: fromLocal(i.date), day: diffDays(i.date, toLocal(b.loadedOn)), quantity: x.quantity, reason: x.reason, note: null, atClose: true } });
      }
      const r = await db.incubationBatch.updateMany({ where: { id: b.id, farmId, present: assigned }, data: { present: 0, status: 'CLOSED', closedOn: fromLocal(i.date) } });
      if (r.count !== 1) throw new DomainError(409, 'BATCH_NOT_BALANCED', `Répartissez les ${k.present} œufs restants`);
      await this.freePlaces(db, b.incubatorId, occupied);
      await this.audit.log(db, { entityType: 'IncubationBatch', entityId: b.id, summary: `a clôturé le n° ${b.number}`, route: `/chargements/${b.id}/bilan`, action: 'ACTION', reason: i.earlyReason ?? null });
      return this.batchDto(db, b.id);
    });
  }

  /**
   * Sortie de poussins (appelée par flock dans sa transaction) : verrouille le chargement, vérifie les
   * poussins prêts (éclos vivants − déjà sortis), libère les places de la couveuse.
   */
  async takeChicks(db: Db, batchId: string, quantity: number): Promise<{ breedId: string; number: number; firstHatchOn: LocalDate | null }> {
    const farmId = Context.farmId();
    const lock = await db.incubationBatch.updateMany({ where: { id: batchId, farmId }, data: touched() });
    if (lock.count !== 1) notFound('Chargement');
    const b = (await db.incubationBatch.findFirst({ where: { id: batchId, farmId }, include: BATCH_INCLUDE }))!;
    const k = countsOf(b, (await this.view.transferred(db, [b.id])).get(b.id) ?? 0);
    if (k.ready < quantity) conflict('INSUFFICIENT_AVAILABLE', `Il ne reste que ${k.ready} poussins à sortir`);
    await this.freePlaces(db, b.incubatorId, quantity);
    const first = b.hatchRecordByBatchId.map((h) => toLocal(h.date)).sort()[0] ?? null;
    return { breedId: b.breedId, number: b.number, firstHatchOn: first };
  }
}
