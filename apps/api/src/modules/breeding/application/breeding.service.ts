import { Injectable } from '@nestjs/common';
import type { Animal as AnimalDto, AnimalInput, BatchAnimalInput, Breed as BreedDto, BreedInput, BreedingGroup as GroupDto, GroupInput } from '@guettgui/contracts';
import { addDays, inbreedingRisk, type LocalDate } from '@guettgui/domain';
import { AuditService, created, touched, type Change } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { DomainEvents } from '../../../core/domain-events';
import { DomainError, conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import { Prisma, type Animal } from '../../../generated/prisma/client';
import { BreedingView, isMemberOn, OUT_STATUSES } from './breeding.view';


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

export interface AnimalEventInput {
  type: 'DEATH' | 'SOLD' | 'CULLED' | 'ISOLATED' | 'RESTING' | 'ACTIVE_BREEDER';
  date: string;
  reason?: string;
}

export interface AssignInput {
  animalId: string;
  from: string;
  confirmInbreeding?: boolean;
}

@Injectable()
export class BreedingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: BreedingView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly events: DomainEvents,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
  ) {}

  // ---------------- Races ----------------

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
      const b = await db.breed.create({ data: { ...created(), name: i.name, shortCode, params: { ...i.params }, notes: i.notes ?? null, active: true } }).catch((e: unknown) => {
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

  // ---------------- Groupes ----------------

  async groups(): Promise<GroupDto[]> {
    await this.meta.load();
    const rows = await this.prisma.breedingGroup.findMany({ where: { farmId: Context.farmId(), status: { not: 'CLOSED' } }, orderBy: { createdAt: 'asc' } });
    return this.view.groups(this.prisma, rows, await this.time.today());
  }

  async group(id: string): Promise<GroupDto> {
    await this.meta.load();
    const g = (await this.prisma.breedingGroup.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Groupe');
    return this.view.group(this.prisma, g, await this.time.today());
  }

  async createGroup(i: GroupInput): Promise<GroupDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      (await db.breed.findFirst({ where: { id: i.breedId, farmId } })) ?? notFound('Race');
      const code = i.code ?? await this.generatedGroupCode(db, farmId);
      if (await db.breedingGroup.findFirst({ where: { farmId, code } })) conflict('VALIDATION_FAILED', 'Ce code est déjà utilisé');
      const g = await db.breedingGroup.create({ data: { ...created(), code, name: i.name, breedId: i.breedId, status: 'ACTIVE' } });
      await this.audit.log(db, { entityType: 'BreedingGroup', entityId: g.id, summary: `a créé ${g.name}`, route: `/groupes/${g.id}` });
      return this.view.group(db, g, today);
    });
  }

  private async generatedGroupCode(db: Db, farmId: string): Promise<string> {
    const existing = await db.breedingGroup.findMany({ where: { farmId }, select: { code: true } });
    const highest = existing.reduce((max, group) => {
      const match = /^G(\d+)$/u.exec(group.code);
      return match?.[1] ? Math.max(max, Number(match[1])) : max;
    }, 0);
    const key = 'breeding-group-code';
    await this.seq.atLeast(db, key, highest, farmId);
    return `G${await this.seq.next(db, key, farmId)}`;
  }

  async assign(groupId: string, i: AssignInput): Promise<GroupDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      const g = (await db.breedingGroup.findFirst({ where: { id: groupId, farmId } })) ?? notFound('Groupe');
      const a = (await db.animal.findFirst({ where: { id: i.animalId, farmId } })) ?? notFound('Animal');
      if (a.breedId !== g.breedId) conflict('VALIDATION_FAILED', 'Cet animal n’est pas de la race du groupe');
      // R-C-9 : un animal vendu, mort ou réformé ne peut plus être affecté.
      if ((OUT_STATUSES as readonly string[]).includes(a.status)) conflict('VALIDATION_FAILED', `${a.tag} n’est plus dans l’élevage`);
      if (a.sex === 'MALE' && !i.confirmInbreeding) {
        const members = (await this.view.assignmentsOfGroups(db, [g.id])).filter((m) => isMemberOn(m, today) && m.animal.sex === 'FEMALE');
        const females = await this.view.animals(db, members.map((m) => m.animal), today);
        const risky = inbreedingRisk(a.tag, new Map(females.map((f) => [f.tag, f.probableSires])));
        if (risky.length > 0) conflict('INBREEDING_RISK', 'Risque de consanguinité avec une poule du groupe');
      }
      await this.placeInGroup(db, a, g.id, i.from as LocalDate, !!i.confirmInbreeding);
      await db.animal.update({ where: { id: a.id }, data: { status: a.status === 'GROWING' ? 'ACTIVE_BREEDER' : undefined, ...touched() } });
      await this.audit.log(db, { entityType: 'BreedingGroup', entityId: g.id, summary: `a mis ${a.tag} dans ${g.name}`, route: `/groupes/${g.id}`, action: 'ACTION' });
      return this.view.group(db, g, today);
    });
  }

  /**
   * Une seule affectation à la fois (contrainte d'exclusion) : l'affectation en cours se termine la veille ;
   * si elle commence le jour même ou après, on la corrige au lieu d'en créer une seconde.
   */
  async placeInGroup(db: Db, a: Animal, groupId: string, from: LocalDate, inbreedingAck = false): Promise<void> {
    const farmId = Context.farmId();
    const overlapping = await db.breederAssignment.findMany({ where: { farmId, animalId: a.id, OR: [{ endDate: null }, { endDate: { gte: fromLocal(from) } }] } });
    let reused = false;
    for (const x of overlapping) {
      if (toLocal(x.startDate) >= from) {
        if (!reused && x.endDate === null) {
          await db.breederAssignment.update({ where: { id: x.id }, data: { groupId, startDate: fromLocal(from), inbreedingAck, ...touched() } });
          reused = true;
        } else {
          throw new DomainError(409, 'VALIDATION_FAILED', 'Cet animal a déjà une affectation à partir de cette date');
        }
      } else {
        await db.breederAssignment.update({ where: { id: x.id }, data: { endDate: fromLocal(addDays(from, -1)), ...touched() } });
      }
    }
    if (!reused) await db.breederAssignment.create({ data: { ...created(), animalId: a.id, groupId, startDate: fromLocal(from), endDate: null, inbreedingAck } });
  }

  async removeMember(groupId: string, animalId: string): Promise<GroupDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      const g = (await db.breedingGroup.findFirst({ where: { id: groupId, farmId } })) ?? notFound('Groupe');
      const asg = (await db.breederAssignment.findFirst({ where: { farmId, groupId: g.id, animalId, endDate: null } })) ?? notFound('Affectation');
      const start = toLocal(asg.startDate);
      await db.breederAssignment.update({ where: { id: asg.id }, data: { endDate: fromLocal(start > today ? start : today), ...touched() } });
      await this.audit.log(db, { entityType: 'BreedingGroup', entityId: g.id, summary: `a retiré un animal de ${g.name}`, route: `/groupes/${g.id}`, action: 'ACTION' });
      return this.view.group(db, g, today);
    });
  }

  // ---------------- Animaux ----------------

  async animals(status: string | undefined): Promise<AnimalDto[]> {
    await this.meta.load();
    const out = status === 'out';
    const rows = await this.prisma.animal.findMany({ where: { farmId: Context.farmId(), status: out ? { in: [...OUT_STATUSES] } : { notIn: [...OUT_STATUSES] } }, orderBy: { tag: 'asc' } });
    return this.view.animals(this.prisma, rows, await this.time.today());
  }

  async animal(id: string): Promise<AnimalDto> {
    await this.meta.load();
    const a = (await this.prisma.animal.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Animal');
    return this.view.animal(this.prisma, a, await this.time.today());
  }

  /** Numéro libre `M-001` / `F-001` (compteur de l'élevage, numéros déjà pris sautés). */
  async nextTag(db: Db, sex: 'MALE' | 'FEMALE'): Promise<string> {
    const prefix = sex === 'MALE' ? 'M' : 'F';
    for (;;) {
      const tag = `${prefix}-${String(await this.seq.next(db, `animal:${prefix}`)).padStart(3, '0')}`;
      if (!(await db.animal.findFirst({ where: { farmId: Context.farmId(), tag }, select: { id: true } }))) return tag;
    }
  }

  async createAnimal(i: AnimalInput): Promise<AnimalDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      (await db.breed.findFirst({ where: { id: i.breedId, farmId } })) ?? notFound('Race');
      // R-C-1 : un animal acheté a une date d'achat.
      if (i.origin === 'PURCHASED' && !i.acquiredOn) unprocessable('VALIDATION_FAILED', 'Indiquez la date d’achat');
      const tag = i.tag || (await this.nextTag(db, i.sex));
      if (await db.animal.findFirst({ where: { farmId, tag } })) conflict('VALIDATION_FAILED', 'Ce numéro existe déjà');
      if (i.groupId) {
        const g = (await db.breedingGroup.findFirst({ where: { id: i.groupId, farmId } })) ?? notFound('Groupe');
        // R-C-1c : un groupe a une seule race.
        if (g.breedId !== i.breedId) conflict('VALIDATION_FAILED', 'Cet animal n’est pas de la race du groupe');
      }
      const a = await db.animal.create({
        data: {
          ...created(), tag, sex: i.sex, breedId: i.breedId, status: i.groupId ? 'ACTIVE_BREEDER' : 'GROWING', origin: i.origin,
          generation: i.origin === 'BORN_ON_FARM' ? 1 : 0, hatchedOn: fromLocal(i.hatchedOn), acquiredOn: fromLocal(i.acquiredOn),
          supplierName: i.supplierName ?? null, lotId: null, notes: i.notes ?? null,
        },
      });
      if (i.groupId) await this.placeInGroup(db, a, i.groupId, (i.acquiredOn ?? today) as LocalDate);
      if (i.priceMinor && i.origin === 'PURCHASED') {
        // La dépense est enregistrée par le module finance (écoute de l'événement).
        await this.events.emit(db, 'breeding.animalPurchased', { farmId, animalId: a.id, tag, date: i.acquiredOn ?? today, amountMinor: i.priceMinor, supplierName: i.supplierName ?? null, breedId: i.breedId });
      }
      await this.audit.log(db, { entityType: 'Animal', entityId: a.id, summary: `a ajouté ${tag}`, route: `/animaux/${a.id}` });
      return this.view.animal(db, a, today);
    });
  }

  /** Ajout en lot : crée N femelles + M mâles d'un coup, numéros auto-générés. */
  async createAnimals(i: BatchAnimalInput): Promise<{ females: number; males: number; total: number }> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    const date = (i.acquiredOn ?? i.hatchedOn ?? today) as LocalDate;

    return this.prisma.tx(async (db) => {
      (await db.breed.findFirst({ where: { id: i.breedId, farmId } })) ?? notFound('Race');
      if (i.origin === 'PURCHASED' && !i.acquiredOn) unprocessable('VALIDATION_FAILED', 'Indiquez la date d\'achat');
      if (i.groupId) {
        const g = (await db.breedingGroup.findFirst({ where: { id: i.groupId, farmId } })) ?? notFound('Groupe');
        if (g.breedId !== i.breedId) conflict('VALIDATION_FAILED', 'Cette race ne correspond pas au groupe');
      }

      const createdIds: { id: string }[] = [];
      for (const [sex, count] of [['FEMALE', i.females], ['MALE', i.males]] as Array<['MALE' | 'FEMALE', number]>) {
        for (let n = 0; n < count; n++) {
          const tag = await this.nextTag(db, sex);
          const a = await db.animal.create({
            data: {
              ...created(), tag, sex, breedId: i.breedId,
              status: i.groupId ? 'ACTIVE_BREEDER' : 'GROWING',
              origin: i.origin,
              generation: i.origin === 'BORN_ON_FARM' ? 1 : 0,
              hatchedOn: fromLocal(i.hatchedOn), acquiredOn: fromLocal(i.acquiredOn),
              supplierName: i.supplierName ?? null, lotId: null, notes: null,
            },
            select: { id: true },
          });
          createdIds.push(a);
        }
      }

      if (i.groupId && createdIds.length > 0) {
        await db.breederAssignment.createMany({
          data: createdIds.map((a) => ({ ...created(), animalId: a.id, groupId: i.groupId!, startDate: fromLocal(date), endDate: null, inbreedingAck: false })),
        });
      }

      const total = createdIds.length;
      await this.audit.log(db, { entityType: 'Animal', entityId: farmId, summary: `a importé ${total} animal${total > 1 ? 'x' : ''} en lot (${i.females} F · ${i.males} M)`, action: 'CREATE' });
      return { females: i.females, males: i.males, total };
    }, { timeout: 120_000 });
  }

  async animalEvent(id: string, i: AnimalEventInput): Promise<AnimalDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      const a = (await db.animal.findFirst({ where: { id, farmId } })) ?? notFound('Animal');
      const status = i.type === 'DEATH' ? 'DEAD' : i.type;
      if ((OUT_STATUSES as readonly string[]).includes(status)) {
        for (const x of await db.breederAssignment.findMany({ where: { farmId, animalId: a.id, endDate: null } })) {
          const start = toLocal(x.startDate);
          await db.breederAssignment.update({ where: { id: x.id }, data: { endDate: fromLocal(start > i.date ? start : i.date), ...touched() } });
        }
      }
      const updated = await db.animal.update({ where: { id: a.id }, data: { status, ...touched() } });
      await db.animalEvent.create({ data: { ...created(), animalId: a.id, type: i.type, date: fromLocal(i.date), reason: i.reason ?? null } });
      await this.audit.log(db, { entityType: 'Animal', entityId: a.id, summary: `a changé l’état de ${a.tag}`, route: `/animaux/${a.id}`, action: 'UPDATE', reason: i.reason ?? null, changes: [{ field: 'status', before: a.status, after: status }] });
      return this.view.animal(db, updated, today);
    });
  }
}
