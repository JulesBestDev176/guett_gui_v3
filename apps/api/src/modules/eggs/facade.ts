import { Injectable } from '@nestjs/common';
import { addDays, diffDays, eggAge, isValidForIncubation, proposeFifo, type EggFertility, type LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { fromLocal, toLocal } from '../../core/dates';
import { conflict, notFound, unprocessable } from '../../core/errors';
import { FarmTime } from '../../core/farm-time.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { BreedingFacade } from '../breeding/facade';
import { EggsService } from './application/eggs.service';

export interface StockCollectionRef {
  id: string;
  breedId: string;
  poolId: string;
  date: LocalDate;
  available: number;
  ageDays: number;
  fertility: EggFertility;
  lotId: string;
  lotCode: string;
}

/** Ce que les autres modules (couvoir, ventes, tableau de bord) peuvent demander au module œufs. */
@Injectable()
export class EggsFacade {
  constructor(private readonly prisma: PrismaService, private readonly eggs: EggsService, private readonly breeding: BreedingFacade, private readonly time: FarmTime) {}

  private async withLotCodes(db: Db | PrismaService, rows: Array<{ id: string; breedId: string; poolId: string; collectedOn: Date; available: number; fertility: EggFertility; eggLotId: string }>, today: LocalDate): Promise<StockCollectionRef[]> {
    const lots = rows.length ? await db.eggLot.findMany({ where: { farmId: Context.farmId(), id: { in: [...new Set(rows.map((c) => c.eggLotId))] } }, select: { id: true, code: true } }) : [];
    const code = new Map(lots.map((l) => [l.id, l.code]));
    return rows.map((c) => {
      const date = toLocal(c.collectedOn);
      return { id: c.id, breedId: c.breedId, poolId: c.poolId, date, available: c.available, ageDays: eggAge(date, today), fertility: c.fertility, lotId: c.eggLotId, lotCode: code.get(c.eggLotId) ?? '—' };
    });
  }

  /** Collectes en stock (disponible > 0, pas trop vieilles), avec âge, fécondité et code de lot. */
  async inStock(breedId?: string): Promise<StockCollectionRef[]> {
    const today = await this.time.today();
    const rows = await this.eggs.inStockRows(this.prisma, today, await this.breeding.settings());
    return this.withLotCodes(this.prisma, rows.filter((c) => !breedId || c.breedId === breedId), today);
  }

  /** Total des œufs en stock (indicateur du jour). */
  async stockTotal(): Promise<number> {
    return (await this.inStock()).reduce((a, c) => a + c.available, 0);
  }

  /** Œufs à couver pondus par jour (moyenne des 14 derniers jours, fécondés) — base des prévisions. */
  async layingPerDay(breedId: string): Promise<number> {
    const today = await this.time.today();
    const r = await this.prisma.eggCollection.aggregate({
      where: { farmId: Context.farmId(), breedId, fertility: 'FERTILE_EXPECTED', collectedOn: { gte: fromLocal(addDays(today, -14)), lt: fromLocal(today) } },
      _sum: { collected: true, damaged: true },
    });
    return ((r._sum.collected ?? 0) - (r._sum.damaged ?? 0)) / 14;
  }

  /** Sort `quantity` œufs du stock en FIFO pour une vente (décréments conditionnels + mouvements) ; 409 si le stock manque. */
  async takeEggs(db: Db, breedId: string, product: 'HATCHING_EGG' | 'TABLE_EGG', quantity: number, refId: string, date: LocalDate): Promise<Array<{ collectionId: string; quantity: number }>> {
    const today = await this.time.today();
    const s = await this.breeding.settings(db);
    const stock = (await this.eggs.inStockRows(db, today, s)).filter((c) => c.breedId === breedId);
    const { allocations, missing } = proposeFifo(
      stock.map((c) => ({ id: c.id, collectedOn: toLocal(c.collectedOn), available: c.available, fertility: c.fertility })),
      quantity,
      date,
      (c) => (product === 'HATCHING_EGG' ? isValidForIncubation(c.collectedOn, date, c.fertility, s) : true),
    );
    if (missing > 0) conflict('INSUFFICIENT_AVAILABLE', `Il manque ${missing} œufs en stock`);
    for (const a of allocations) {
      await this.eggs.take(db, a.collectionId, a.quantity, { date, type: product === 'HATCHING_EGG' ? 'SALE_HATCHING' : 'SALE_TABLE', refId }, `Il manque ${quantity} œufs en stock`);
    }
    return allocations.map((a) => ({ collectionId: a.collectionId, quantity: a.quantity }));
  }

  /** Œufs fécondés qui ne seront plus bons à couver demain, et ceux déjà trop vieux (alertes). */
  async expiringCounts(): Promise<{ expiringTomorrow: number; expired: number }> {
    const s = await this.breeding.settings();
    const stock = await this.inStock();
    const fertile = stock.filter((c) => c.fertility === 'FERTILE_EXPECTED');
    return {
      expiringTomorrow: fertile.filter((c) => c.ageDays === s.hatchingMaxAgeDays).reduce((a, c) => a + c.available, 0),
      expired: fertile.filter((c) => c.ageDays > s.hatchingMaxAgeDays).reduce((a, c) => a + c.available, 0),
    };
  }

  /** Pools dont la ponte est saisie à la date donnée (tâche « Ponte »). */
  async poolsCollectedOn(date: LocalDate): Promise<Set<string>> {
    const rows = await this.prisma.eggCollection.findMany({ where: { farmId: Context.farmId(), collectedOn: fromLocal(date) }, select: { poolId: true } });
    return new Set(rows.map((r) => r.poolId));
  }

  /** Œufs ramassés par race depuis une date (bilans). */
  async collectedByBreedSince(from: LocalDate, to?: LocalDate): Promise<Map<string, number>> {
    const rows = await this.prisma.eggCollection.groupBy({ by: ['breedId'], where: { farmId: Context.farmId(), collectedOn: { gte: fromLocal(from), ...(to ? { lte: fromLocal(to) } : {}) } }, _sum: { collected: true } });
    return new Map(rows.map((r) => [r.breedId, r._sum.collected ?? 0]));
  }

  /** Date, pool, race et code de lot des collectes par id (origine des chargements). */
  async collectionsInfo(ids: string[], db: Db | PrismaService = this.prisma): Promise<Map<string, { date: LocalDate; poolId: string; breedId: string; lotCode: string }>> {
    if (ids.length === 0) return new Map();
    const rows = await db.eggCollection.findMany({ where: { farmId: Context.farmId(), id: { in: ids } }, include: { eggLot: { select: { code: true } } } });
    return new Map(rows.map((c) => [c.id, { date: toLocal(c.collectedOn), poolId: c.poolId, breedId: c.breedId, lotCode: c.eggLot.code }]));
  }

  /** Collectes candidates à un chargement : race, fécondées, disponibles, ramassées jusqu'à aujourd'hui. */
  async hatchingCandidates(breedId: string): Promise<StockCollectionRef[]> {
    const today = await this.time.today();
    const rows = await this.prisma.eggCollection.findMany({
      where: { farmId: Context.farmId(), breedId, fertility: 'FERTILE_EXPECTED', available: { gt: 0 }, collectedOn: { lte: fromLocal(today) } },
      orderBy: { collectedOn: 'asc' },
    });
    return this.withLotCodes(this.prisma, rows, today);
  }

  /** Prend des œufs d'une collecte pour un chargement (race, âge, disponible conditionnel) ; renvoie l'âge au chargement. */
  async takeForIncubation(db: Db, e: { collectionId: string; quantity: number; breedId: string; date: LocalDate; batchId: string }): Promise<{ ageDays: number }> {
    const c = (await db.eggCollection.findFirst({ where: { id: e.collectionId, farmId: Context.farmId() } })) ?? notFound('Collecte');
    const date = toLocal(c.collectedOn);
    if (c.breedId !== e.breedId) unprocessable('VALIDATION_FAILED', 'Œufs d’une autre race');
    if (date > e.date) unprocessable('VALIDATION_FAILED', `Les œufs du ${date} ne sont pas encore pondus le ${e.date}`);
    if (!isValidForIncubation(date, e.date, c.fertility, await this.breeding.settings(db))) conflict('EGG_EXPIRED', `Les œufs du ${date} ne peuvent plus être couvés`);
    await this.eggs.take(db, c.id, e.quantity, { date: e.date, type: 'INCUBATION', refId: e.batchId }, 'Quelqu’un a déjà utilisé ces œufs');
    return { ageDays: diffDays(e.date, date) };
  }
}
