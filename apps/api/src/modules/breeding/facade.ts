import { Injectable } from '@nestjs/common';
import type { BreedParams, FarmSettings } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { created } from '../../core/audit.service';
import { Context } from '../../core/context';
import { fromLocal } from '../../core/dates';
import { conflict, notFound } from '../../core/errors';
import { FarmTime } from '../../core/farm-time.service';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { BreedingPorts, type SireSourcesFn } from './application/breeding.ports';
import { BreedingService } from './application/breeding.service';
import { BreedingView, isMemberOn, OUT_STATUSES } from './application/breeding.view';
import { readFarmSettings } from './infrastructure/farm-settings';

export interface BreedRef {
  id: string;
  name: string;
  shortCode: string;
  params: BreedParams;
  active: boolean;
}

export interface GroupRef {
  id: string;
  code: string;
  name: string;
  breedId: string;
  status: 'PREPARING' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
}

export interface GroupSummary extends GroupRef {
  males: number;
  females: number;
  femalesPerMale: number | null;
  noMale: boolean;
}

/** Ce que les autres modules peuvent demander au module reproducteurs (races, groupes, animaux). */
@Injectable()
export class BreedingFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ports: BreedingPorts,
    private readonly view: BreedingView,
    private readonly service: BreedingService,
    private readonly meta: MetaService,
    private readonly time: FarmTime,
  ) {}

  /** Paramètres de l'élevage courant (durées des œufs, ratio cible…). */
  settings(db: Db | PrismaService = this.prisma): Promise<FarmSettings> {
    return readFarmSettings(db as Db);
  }

  /** Liste des races de l'élevage avec leurs paramètres d'incubation. */
  async breeds(db: Db | PrismaService = this.prisma): Promise<BreedRef[]> {
    const rows = await db.breed.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => ({ id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active }));
  }

  /** Une race par id, sinon 404 « Race introuvable ». */
  async breed(db: Db | PrismaService, id: string): Promise<BreedRef> {
    const b = (await db.breed.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Race');
    return { id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active };
  }

  /** Un groupe par id, sinon 404 « Groupe introuvable ». */
  async group(db: Db | PrismaService, id: string): Promise<GroupRef> {
    const g = (await db.breedingGroup.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Groupe');
    return { id: g.id, code: g.code, name: g.name, breedId: g.breedId, status: g.status };
  }

  /** Groupes (codes, noms) par id, sans erreur pour les ids inconnus. */
  async groupsByIds(ids: string[], db: Db | PrismaService = this.prisma): Promise<Map<string, GroupRef>> {
    if (ids.length === 0) return new Map();
    const rows = await db.breedingGroup.findMany({ where: { farmId: Context.farmId(), id: { in: ids } } });
    return new Map(rows.map((g) => [g.id, { id: g.id, code: g.code, name: g.name, breedId: g.breedId, status: g.status }]));
  }

  /** Coqs actifs d'un groupe à une date (détermine si les œufs sont fécondés, R-P-10). */
  async activeMales(db: Db | PrismaService, groupId: string, on: LocalDate): Promise<number> {
    const rows = await this.view.assignmentsOfGroups(db as Db, [groupId]);
    // Un coq sorti depuis (vendu, mort, réformé) était actif jusqu'à sa sortie (isMemberOn borne par les dates).
    return rows.filter((a) => isMemberOn(a, on) && a.animal.sex === 'MALE' && (a.animal.status === 'ACTIVE_BREEDER' || (OUT_STATUSES as readonly string[]).includes(a.animal.status))).length;
  }

  /** Groupes actifs avec effectifs, ratio et « sans coq » (alertes, tâches du jour). */
  async activeGroups(): Promise<GroupSummary[]> {
    await this.meta.load();
    const rows = await this.prisma.breedingGroup.findMany({ where: { farmId: Context.farmId(), status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } });
    const dtos = await this.view.groups(this.prisma, rows, await this.time.today());
    return dtos.map((g) => ({ id: g.id, code: g.code, name: g.name, breedId: g.breedId, status: g.status, males: g.males, females: g.females, femalesPerMale: g.femalesPerMale, noMale: g.noMale }));
  }

  /** Numéros de bague des animaux par id. */
  async animalLabels(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.animal.findMany({ where: { farmId: Context.farmId(), id: { in: ids } }, select: { id: true, tag: true } });
    return new Map(rows.map((a) => [a.id, a.tag]));
  }

  /** Noms des groupes par id. */
  async groupLabels(ids: string[]): Promise<Map<string, string>> {
    const m = await this.groupsByIds(ids);
    return new Map([...m.values()].map((g) => [g.id, g.name]));
  }

  /** Crée `count` reproducteurs nés ici à partir d'un lot (« garder comme reproducteurs »), dans la transaction. */
  async createBornAnimals(db: Db, e: { count: number; sex: 'MALE' | 'FEMALE'; breedId: string; hatchedOn: LocalDate; lotId: string; groupId?: string; date: LocalDate }): Promise<string[]> {
    // R-C-1c : un groupe a une seule race.
    if (e.groupId && (await this.group(db, e.groupId)).breedId !== e.breedId) conflict('VALIDATION_FAILED', 'Ces sujets ne sont pas de la race du groupe');
    const ids: string[] = [];
    for (let k = 0; k < e.count; k++) {
      const tag = await this.service.nextTag(db, e.sex);
      const a = await db.animal.create({
        data: { ...created(), tag, sex: e.sex, breedId: e.breedId, status: e.groupId ? 'ACTIVE_BREEDER' : 'GROWING', origin: 'BORN_ON_FARM', generation: 1, hatchedOn: fromLocal(e.hatchedOn), acquiredOn: null, supplierName: null, lotId: e.lotId, notes: null },
      });
      if (e.groupId) await this.service.placeInGroup(db, a, e.groupId, e.date);
      ids.push(a.id);
    }
    return ids;
  }

  /** Branche la source des origines (groupe, jour de ponte) des lots d'élevage — fourni par flock. */
  registerSireSources(fn: SireSourcesFn): void {
    this.ports.sireSources = fn;
  }
}
