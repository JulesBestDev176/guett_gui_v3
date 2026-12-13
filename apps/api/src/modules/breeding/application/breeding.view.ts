import { Injectable } from '@nestjs/common';
import type { Animal as AnimalDto, Breed as BreedDto, BreedingGroup as GroupDto, BreedParams } from '@guettgui/contracts';
import { ratioCheck, type LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { Animal, BreederAssignment, Breed, BreedingGroup } from '../../../generated/prisma/client';
import { readFarmSettings } from '../infrastructure/farm-settings';
import { BreedingPorts } from './breeding.ports';

/** Statuts d'un reproducteur encore compté dans son groupe. */
export const IN_GROUP_STATUSES = ['ACTIVE_BREEDER', 'RESTING', 'SICK', 'ISOLATED'] as const;

export type AssignmentWithAnimal = BreederAssignment & { animal: Animal };

/** Statuts d'un animal sorti de l'élevage (R-C-9) : ses affectations sont fermées à la date de l'événement. */
export const OUT_STATUSES = ['SOLD', 'DEAD', 'CULLED'] as const;

/**
 * Affectation valable au jour `on` (R-C-5) et animal présent dans le groupe ce jour-là.
 * Un animal sorti depuis (vendu, mort, réformé) comptait jusqu'à la veille de sa sortie : la composition
 * d'une date passée (fécondité d'une collecte, pères probables R-C-3) ne dépend pas de son statut actuel.
 */
export function isMemberOn(a: AssignmentWithAnimal, on: LocalDate): boolean {
  const from = toLocal(a.startDate);
  const to = toLocal(a.endDate);
  if (from > on || (to !== null && to < on)) return false;
  if ((IN_GROUP_STATUSES as readonly string[]).includes(a.animal.status)) return true;
  return (OUT_STATUSES as readonly string[]).includes(a.animal.status) && to !== null && on < to;
}

@Injectable()
export class BreedingView {
  constructor(private readonly meta: MetaService, private readonly ports: BreedingPorts) {}

  breed(b: Breed): BreedDto {
    return { id: b.id, name: b.name, shortCode: b.shortCode, params: { ...(b.params as unknown as BreedParams) }, notes: b.notes, active: b.active, meta: this.meta.meta(b) };
  }

  /** Affectations (avec animal) des groupes donnés ; le filtrage par date se fait en mémoire. */
  async assignmentsOfGroups(db: Db, groupIds: string[]): Promise<AssignmentWithAnimal[]> {
    if (groupIds.length === 0) return [];
    return db.breederAssignment.findMany({ where: { farmId: Context.farmId(), groupId: { in: groupIds } }, include: { animal: true }, orderBy: { startDate: 'asc' } });
  }

  async groups(db: Db, rows: BreedingGroup[], today: LocalDate): Promise<GroupDto[]> {
    const [assignments, settings] = await Promise.all([
      db.breederAssignment.findMany({
        where: { farmId: Context.farmId(), groupId: { in: rows.map((g) => g.id) }, startDate: { lte: fromLocal(today) }, OR: [{ endDate: null }, { endDate: { gte: fromLocal(today) } }] },
        include: { animal: true },
        orderBy: { startDate: 'asc' },
      }),
      readFarmSettings(db),
    ]);
    return rows.map((g) => {
      const members = assignments.filter((a) => a.groupId === g.id && isMemberOn(a, today));
      const males = members.filter((m) => m.animal.sex === 'MALE').length;
      const females = members.length - males;
      const r = ratioCheck(males, females, settings.femalesPerMaleTarget);
      return {
        id: g.id, code: g.code, name: g.name, breedId: g.breedId, status: g.status, males, females,
        femalesPerMale: r.femalesPerMale, noMale: r.noMale,
        members: members.map((m) => ({ animalId: m.animal.id, tag: m.animal.tag, sex: m.animal.sex, since: toLocal(m.startDate) })),
        meta: this.meta.meta(g),
      };
    });
  }

  async group(db: Db, g: BreedingGroup, today: LocalDate): Promise<GroupDto> {
    return (await this.groups(db, [g], today))[0]!;
  }

  /** Pères probables : coqs présents dans le groupe d'origine le jour de la ponte (R-C-7). */
  async probableSires(db: Db, lotIds: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    if (lotIds.length === 0) return out;
    const sources = await this.ports.sireSources(db, lotIds);
    const groupIds = [...new Set([...sources.values()].flat().map((s) => s.groupId))];
    const assignments = await this.assignmentsOfGroups(db, groupIds);
    for (const lotId of lotIds) {
      const sires = new Set<string>();
      for (const s of sources.get(lotId) ?? []) {
        assignments.filter((a) => a.groupId === s.groupId && a.animal.sex === 'MALE' && isMemberOn(a, s.date)).forEach((a) => sires.add(a.animal.tag));
      }
      out.set(lotId, [...sires]);
    }
    return out;
  }

  async animals(db: Db, rows: Animal[], today: LocalDate): Promise<AnimalDto[]> {
    const ids = rows.map((a) => a.id);
    const [current, sires] = await Promise.all([
      db.breederAssignment.findMany({
        where: { farmId: Context.farmId(), animalId: { in: ids }, startDate: { lte: fromLocal(today) }, OR: [{ endDate: null }, { endDate: { gte: fromLocal(today) } }] },
      }),
      this.probableSires(db, [...new Set(rows.filter((a) => a.origin === 'BORN_ON_FARM' && a.lotId).map((a) => a.lotId!))]),
    ]);
    return rows.map((a) => ({
      id: a.id, tag: a.tag, sex: a.sex, breedId: a.breedId, status: a.status, origin: a.origin, generation: a.generation,
      hatchedOn: toLocal(a.hatchedOn), acquiredOn: toLocal(a.acquiredOn),
      groupId: current.find((x) => x.animalId === a.id)?.groupId ?? null,
      supplierName: a.supplierName,
      probableSires: a.origin === 'BORN_ON_FARM' && a.lotId ? sires.get(a.lotId) ?? [] : [],
      notes: a.notes,
      meta: this.meta.meta(a),
    }));
  }

  async animal(db: Db, a: Animal, today: LocalDate): Promise<AnimalDto> {
    return (await this.animals(db, [a], today))[0]!;
  }
}
