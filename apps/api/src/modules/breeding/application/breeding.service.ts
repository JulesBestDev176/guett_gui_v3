import { Injectable } from '@nestjs/common';
import { breederEventCounts, type AddBreedersInput, type Breed as BreedDto, type BreederPool as PoolDto, type BreedInput, type BreederExitInput, type BreederEventEditInput } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { AuditService, created, touched, type Change } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import { Prisma } from '../../../generated/prisma/client';
import { BreedingView } from './breeding.view';

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

function breedCodeBase(name: string): string {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3);
}

function breedCodeSuffix(code: string, base: string): number {
  if (code === base) return 1;
  const suffix = code.startsWith(base) ? code.slice(base.length) : '';
  return /^\d+$/.test(suffix) ? Number(suffix) : 0;
}

@Injectable()
export class BreedingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: BreedingView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
  ) {}

  // ── Races ──────────────────────────────────────────────────────────────────

  async breeds(): Promise<BreedDto[]> {
    await this.meta.load();
    const rows = await this.prisma.breed.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => this.view.breed(b));
  }

  async createBreed(i: BreedInput): Promise<BreedDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const shortCode = i.shortCode ?? await this.generatedBreedCode(db, farmId, i.name);
      if (await db.breed.findFirst({ where: { farmId, shortCode } })) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
      const b = await db.breed.create({
        data: { ...created(), farmId, name: i.name, shortCode, params: { ...i.params }, notes: i.notes ?? null, active: true },
      }).catch((e: unknown) => {
        if (isUniqueViolation(e)) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
        throw e;
      });
      await this.audit.log(db, { entityType: 'Breed', entityId: b.id, summary: `a créé la race ${b.name}`, route: '/parametres/races' });
      return b;
    });
    return this.view.breed(row);
  }

  private async generatedBreedCode(db: Db, farmId: string, name: string): Promise<string> {
    const base = breedCodeBase(name);
    if (!base) unprocessable('VALIDATION_FAILED', 'Le nom doit contenir au moins une lettre ou un chiffre');
    const existing = await db.breed.findMany({ where: { farmId }, select: { shortCode: true } });
    const highest = existing.reduce((max, breed) => Math.max(max, breedCodeSuffix(breed.shortCode, base)), 0);
    const key = `breed-short-code:${base}`;
    await this.seq.atLeast(db, key, highest, farmId);
    const sequence = await this.seq.next(db, key, farmId);
    return sequence === 1 ? base : `${base}${sequence}`;
  }

  async updateBreed(id: string, i: Partial<BreedInput>): Promise<BreedDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      const b = (await db.breed.findFirst({ where: { id, farmId } })) ?? notFound('Race');
      checkVersion(b);
      if (i.shortCode && i.shortCode !== b.shortCode && (await db.breed.findFirst({ where: { farmId, shortCode: i.shortCode } }))) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
      const changes: Change[] = Object.entries(i).filter(([, v]) => v !== undefined).map(([k, v]) => ({ field: k, before: (b as unknown as Record<string, unknown>)[k], after: v }));
      const params = i.params ? { ...(b.params as Record<string, unknown>), ...i.params } : (b.params as Prisma.InputJsonValue);
      const updated = await db.breed.update({
        where: { id: b.id },
        data: { name: i.name ?? undefined, shortCode: i.shortCode ?? undefined, notes: i.notes ?? undefined, params: params as Prisma.InputJsonValue, ...touched() },
      });
      await this.audit.log(db, { entityType: 'Breed', entityId: b.id, summary: `a modifié la race ${updated.name}`, route: '/parametres/races', action: 'UPDATE', changes });
      return updated;
    });
    return this.view.breed(row);
  }

  // ── Pool de reproductrices ─────────────────────────────────────────────────

  async pools(): Promise<PoolDto[]> {
    await this.meta.load();
    const farmId = Context.farmId();
    const rows = await this.prisma.breederPool.findMany({ where: { farmId }, orderBy: { createdAt: 'asc' }, include: { events: { orderBy: { date: 'desc' } } } });
    return Promise.all(rows.map((p) => this.view.pool(this.prisma as unknown as Db, p, p.events)));
  }

  async getPool(id: string): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const p = (await this.prisma.breederPool.findFirst({ where: { id, farmId }, include: { events: { orderBy: { date: 'desc' } } } })) ?? notFound('Pool');
    return this.view.pool(this.prisma as unknown as Db, p, p.events);
  }

  /** Trouve ou crée le pool de la race (upsert). Utilisé en interne et par la façade. */
  async findOrCreatePool(db: Db, breedId: string): Promise<{ id: string; maleCount: number; femaleCount: number }> {
    const farmId = Context.farmId();
    return db.breederPool.upsert({
      where: { farmId_breedId: { farmId, breedId } },
      create: { ...created(), farmId, breedId, maleCount: 0, femaleCount: 0, status: 'ACTIVE' },
      update: {},
    });
  }

  async addBreeders(id: string, i: AddBreedersInput, target: 'pool' | 'breed' = 'pool'): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    if (i.date > await this.time.today()) unprocessable('VALIDATION_FAILED', 'La date d’entrée ne peut pas être dans le futur');
    const birthDate = i.type === 'BORN' ? i.date : i.hatchedOn;
    const hatchedOn = birthDate ? fromLocal(birthDate) : null;
    return this.prisma.tx(async (db) => {
      let poolId = id;
      if (target === 'breed') {
        const breed = (await db.breed.findFirst({ where: { id, farmId, active: true }, select: { id: true } })) ?? notFound('Race');
        poolId = (await this.findOrCreatePool(db, breed.id)).id;
      }
      const changed = await db.breederPool.updateMany({
        where: { id: poolId, farmId, status: 'ACTIVE' },
        data: { maleCount: { increment: i.males }, femaleCount: { increment: i.females }, ...touched() },
      });
      const p = (await db.breederPool.findFirst({ where: { id: poolId, farmId } })) ?? notFound('Groupe de reproducteurs');
      if (!changed.count) conflict('VALIDATION_FAILED', 'Ce groupe est clôturé');
      if (i.males > 0) await db.breederPoolEvent.create({ data: { ...created(), farmId, poolId: p.id, date: fromLocal(i.date), hatchedOn, type: i.type, sex: 'MALE', quantity: i.males, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      if (i.females > 0) await db.breederPoolEvent.create({ data: { ...created(), farmId, poolId: p.id, date: fromLocal(i.date), hatchedOn, type: i.type, sex: 'FEMALE', quantity: i.females, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      await this.audit.log(db, { entityType: 'BreederPool', entityId: p.id, summary: `a ajouté ${i.males + i.females} reproducteur(s) (${i.males}♂ ${i.females}♀)`, route: `/reproducteurs/${p.id}`, action: 'ACTION' });
      const updated = await db.breederPool.findUniqueOrThrow({ where: { id: p.id }, include: { events: { orderBy: { date: 'desc' } } } });
      return this.view.pool(db, updated, updated.events);
    });
  }

  async editEvent(id: string, eventId: string, input: BreederEventEditInput): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    if (input.date > await this.time.today()) unprocessable('VALIDATION_FAILED', 'La date ne peut pas être dans le futur');
    return this.prisma.tx(async (db) => {
      // Sérialise les corrections avec les ajouts et sorties qui écrivent sur ce groupe.
      const [group] = await db.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM breeder_pools WHERE id = ${id}::uuid AND farm_id = ${farmId}::uuid FOR UPDATE
      `;
      if (!group) notFound('Groupe de reproducteurs');
      const event = (await db.breederPoolEvent.findFirst({ where: { id: eventId, poolId: id, farmId } })) ?? notFound('Événement');
      const date = fromLocal(input.date);
      const manualBirth = event.type === 'BORN' && !event.lotId;
      if (!manualBirth && event.hatchedOn && date < event.hatchedOn) {
        unprocessable('VALIDATION_FAILED', 'La date ne peut pas précéder l’éclosion');
      }
      const before = breederEventCounts(event.type, event.sex, event.quantity);
      const after = breederEventCounts(event.type, input.sex, input.quantity);
      const males = after.males - before.males;
      const females = after.females - before.females;
      const result = await db.breederPool.updateMany({
        where: { id, farmId, maleCount: { gte: Math.max(0, -males) }, femaleCount: { gte: Math.max(0, -females) } },
        data: { maleCount: { increment: males }, femaleCount: { increment: females }, ...touched() },
      });
      if (!result.count) conflict('INSUFFICIENT_AVAILABLE', 'Cette correction rendrait un effectif négatif');
      await db.breederPoolEvent.update({
        where: { id: eventId },
        data: { date, quantity: input.quantity, sex: input.sex, reason: input.reason, ...(manualBirth ? { hatchedOn: date } : {}), ...touched() },
      });
      await this.audit.log(db, {
        entityType: 'BreederPool', entityId: id, summary: 'a corrigé un événement', route: `/reproducteurs/${id}`, action: 'UPDATE',
        changes: [
          { field: 'date', before: toLocal(event.date), after: input.date },
          { field: 'quantity', before: event.quantity, after: input.quantity },
          { field: 'sex', before: event.sex, after: input.sex },
          { field: 'reason', before: event.reason, after: input.reason },
        ],
      });
      const updated = await db.breederPool.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { date: 'desc' } } } });
      return this.view.pool(db, updated, updated.events);
    });
  }

  async recordExit(id: string, i: BreederExitInput): Promise<PoolDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const males = i.sex === 'MALE' ? i.quantity : i.sex === 'MIXED' ? Math.ceil(i.quantity / 2) : 0;
      const females = i.sex === 'FEMALE' ? i.quantity : i.sex === 'MIXED' ? Math.floor(i.quantity / 2) : 0;
      const r = await db.breederPool.updateMany({
        where: {
          id, farmId, status: 'ACTIVE',
          ...(males > 0 ? { maleCount: { gte: males } } : {}),
          ...(females > 0 ? { femaleCount: { gte: females } } : {}),
        },
        data: {
          ...(males > 0 ? { maleCount: { decrement: males } } : {}),
          ...(females > 0 ? { femaleCount: { decrement: females } } : {}),
          ...touched(),
        },
      });
      if (r.count !== 1) {
        const p = (await db.breederPool.findFirst({ where: { id, farmId } })) ?? notFound('Pool');
        if (p.status !== 'ACTIVE') conflict('VALIDATION_FAILED', 'Ce pool est clôturé');
        conflict('INSUFFICIENT_AVAILABLE', `Effectif insuffisant (${p.maleCount}♂ ${p.femaleCount}♀)`);
      }
      await db.breederPoolEvent.create({ data: { ...created(), farmId, poolId: id, date: fromLocal(i.date), type: i.type, sex: i.sex, quantity: i.quantity, subGroup: i.subGroup ?? null, reason: i.reason ?? null } });
      const typeLabel = i.type === 'DEATH' ? 'décès' : i.type === 'SALE' ? 'vente' : 'réforme';
      await this.audit.log(db, { entityType: 'BreederPool', entityId: id, summary: `a noté ${i.quantity} ${typeLabel}(s)`, route: `/reproducteurs/${id}`, action: 'ACTION', reason: i.reason ?? null });
      const updated = await db.breederPool.findUniqueOrThrow({ where: { id }, include: { events: { orderBy: { date: 'desc' } } } });
      return this.view.pool(db, updated, updated.events);
    });
  }

  /** Appelée par la façade lors d'une promotion de lot → pool. Dans la transaction de l'appelant. */
  async promoteToPool(db: Db, breedId: string, males: number, females: number, date: LocalDate, lotId: string, hatchedOn: LocalDate): Promise<void> {
    const farmId = Context.farmId();
    const p = await this.findOrCreatePool(db, breedId);
    await db.breederPool.update({
      where: { id: p.id },
      data: { maleCount: { increment: males }, femaleCount: { increment: females }, ...touched() },
    });
    const born = { ...created(), farmId, poolId: p.id, date: fromLocal(date), hatchedOn: fromLocal(hatchedOn), type: 'BORN' as const, lotId, subGroup: null, reason: null };
    if (males > 0) await db.breederPoolEvent.create({ data: { ...born, sex: 'MALE', quantity: males } });
    if (females > 0) await db.breederPoolEvent.create({ data: { ...born, sex: 'FEMALE', quantity: females } });
  }
}
