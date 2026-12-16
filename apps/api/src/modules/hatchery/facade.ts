import { Injectable } from '@nestjs/common';
import type { IncubationBatch as BatchDto, Incubator as IncubatorDto } from '@guettgui/contracts';
import type { LocalDate, Rate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { toLocal } from '../../core/dates';
import { FarmTime } from '../../core/farm-time.service';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { HatcheryPorts, type ReservedByBatchFn, type TransferredFn } from './application/hatchery.ports';
import { HatcheryService } from './application/hatchery.service';
import { BATCH_INCLUDE, HatcheryView, OPEN_STATUSES } from './application/hatchery.view';

/** Ce que les autres modules (lots, ventes, tableau de bord, bilans) peuvent demander au couvoir. */
@Injectable()
export class HatcheryFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: HatcheryService,
    private readonly view: HatcheryView,
    private readonly ports: HatcheryPorts,
    private readonly meta: MetaService,
    private readonly time: FarmTime,
  ) {}

  private get db(): Db {
    return this.prisma as unknown as Db;
  }

  /** Chargements ouverts (calendrier, poussins prêts, éclos, présents, prévision `expectedChicks`, couveuse). */
  async openBatches(breedId?: string): Promise<BatchDto[]> {
    await this.meta.load();
    const rows = await this.prisma.incubationBatch.findMany({
      where: { farmId: Context.farmId(), status: { in: [...OPEN_STATUSES] }, ...(breedId ? { breedId } : {}) },
      include: BATCH_INCLUDE,
      orderBy: { number: 'asc' },
    });
    return this.view.batches(this.db, rows, await this.time.today());
  }

  /** Couveuses en service ou en maintenance (places libres, retournements du jour). */
  async incubators(): Promise<IncubatorDto[]> {
    return this.service.incubators();
  }

  /** Places totales des couveuses actives (diagnostic de capacité). */
  async activeCapacity(): Promise<number> {
    const r = await this.prisma.incubator.aggregate({ where: { farmId: Context.farmId(), status: 'ACTIVE' }, _sum: { capacity: true } });
    return r._sum.capacity ?? 0;
  }

  /** Taux historiques de fécondité et d'éclosion par race (bilans, prévisions). */
  async breedRates(breedIds: string[], from?: LocalDate, to?: LocalDate): Promise<Map<string, { fertility: Rate; hatch: Rate }>> {
    return this.view.breedRates(this.db, breedIds, from, to);
  }

  /** Sort `quantity` poussins prêts d'un chargement (verrou + contrôle, places libérées) dans la transaction de l'appelant. */
  takeChicks(db: Db, batchId: string, quantity: number): Promise<{ breedId: string; number: number; firstHatchOn: LocalDate | null }> {
    return this.service.takeChicks(db, batchId, quantity);
  }

  /** N° de chargement, race et première éclosion par id. */
  async batchesInfo(ids: string[], db: Db | PrismaService = this.prisma): Promise<Map<string, { number: number; breedId: string; firstHatchOn: LocalDate | null }>> {
    if (ids.length === 0) return new Map();
    const rows = await db.incubationBatch.findMany({ where: { farmId: Context.farmId(), id: { in: ids } }, include: { hatchRecordByBatchId: { select: { date: true } } } });
    return new Map(rows.map((b) => [b.id, { number: b.number, breedId: b.breedId, firstHatchOn: b.hatchRecordByBatchId.map((h) => toLocal(h.date)).sort()[0] ?? null }]));
  }

  /** Collectes d'œufs d'origine de chaque chargement (généalogie probable). */
  async sourceCollections(batchIds: string[], db: Db | PrismaService = this.prisma): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    if (batchIds.length === 0) return out;
    const rows = await db.batchSource.findMany({ where: { farmId: Context.farmId(), batchId: { in: batchIds } }, select: { batchId: true, collectionId: true } });
    for (const r of rows) out.set(r.batchId, [...(out.get(r.batchId) ?? []), r.collectionId]);
    return out;
  }

  /** Branche le compteur de poussins sortis par chargement — fourni par flock. */
  registerTransferredCounter(fn: TransferredFn): void {
    this.ports.transferred = fn;
  }

  /** Branche le compteur de poussins réservés par chargement — fourni par ventes. */
  registerReservedByBatch(fn: ReservedByBatchFn): void {
    this.ports.reservedByBatch = fn;
  }
}
