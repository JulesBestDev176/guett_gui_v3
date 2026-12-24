import { Injectable } from '@nestjs/common';
import type { BreedParams, FarmSettings } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { notFound } from '../../core/errors';
import { FarmTime } from '../../core/farm-time.service';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { readFarmSettings } from './infrastructure/farm-settings';
import { BreedingService } from './application/breeding.service';

export interface BreedRef {
  id: string;
  name: string;
  shortCode: string;
  params: BreedParams;
  active: boolean;
}

/** Ce que les autres modules peuvent demander au module reproducteurs. */
@Injectable()
export class BreedingFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: BreedingService,
    private readonly meta: MetaService,
    private readonly time: FarmTime,
  ) {}

  /** Paramètres de l'élevage courant. */
  settings(db: Db | PrismaService = this.prisma): Promise<FarmSettings> {
    return readFarmSettings(db as Db);
  }

  /** Liste des races avec leurs paramètres. */
  async breeds(db: Db | PrismaService = this.prisma): Promise<BreedRef[]> {
    const rows = await db.breed.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return rows.map((b) => ({ id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active }));
  }

  /** Une race par id, sinon 404. */
  async breed(db: Db | PrismaService, id: string): Promise<BreedRef> {
    const b = (await db.breed.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Race');
    return { id: b.id, name: b.name, shortCode: b.shortCode, params: b.params as unknown as BreedParams, active: b.active };
  }

  /** Nombre de mâles actifs dans le pool de la race (pour fertilité des œufs). */
  async activeMalesByBreed(breedId: string, db: Db | PrismaService = this.prisma): Promise<number> {
    const p = await db.breederPool.findUnique({ where: { farmId_breedId: { farmId: Context.farmId(), breedId } }, select: { maleCount: true, status: true } });
    return p?.status === 'ACTIVE' ? (p.maleCount ?? 0) : 0;
  }

  /** Pools actifs avec effectifs (dashboard, alertes). */
  async activePools(): Promise<Array<{ id: string; breedId: string; males: number; females: number; noMale: boolean }>> {
    await this.meta.load();
    const rows = await this.prisma.breederPool.findMany({ where: { farmId: Context.farmId(), status: 'ACTIVE' } });
    return rows.map((p) => ({ id: p.id, breedId: p.breedId, males: p.maleCount, females: p.femaleCount, noMale: p.maleCount === 0 }));
  }

  /** Transfère N♂ + M♀ d'un lot vers le pool de la race (appelé par FlockService.promote). */
  async addToPool(db: Db, breedId: string, males: number, females: number, date: LocalDate, lotId: string, hatchedOn: LocalDate): Promise<void> {
    return this.service.promoteToPool(db, breedId, males, females, date, lotId, hatchedOn);
  }

  /** Retourne l'id du pool d'une race (utile pour la collecte d'œufs). */
  async poolIdForBreed(breedId: string, db: Db | PrismaService = this.prisma): Promise<string | null> {
    const p = await db.breederPool.findUnique({ where: { farmId_breedId: { farmId: Context.farmId(), breedId } }, select: { id: true } });
    return p?.id ?? null;
  }

  /** Pools par ids (libellés pour la santé). */
  async pools(ids: string[]): Promise<Map<string, { breedName: string; males: number; females: number }>> {
    if (ids.length === 0) return new Map();
    const farmId = Context.farmId();
    const rows = await this.prisma.breederPool.findMany({ where: { farmId, id: { in: ids } }, include: { breed: { select: { name: true } } } });
    return new Map(rows.map((p) => [p.id, { breedName: p.breed.name, males: p.maleCount, females: p.femaleCount }]));
  }
}
