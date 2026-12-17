import type { PageWindow } from '../../../core/pagination';
import { Injectable } from '@nestjs/common';
import type { StockItem } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import type { z } from 'zod';
import type { stockItemInput, stockMovementInput } from '@guettgui/contracts';
import { AuditService, created, touched } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal } from '../../../core/dates';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import type { StockItem as StockItemRow } from '../../../generated/prisma/client';
import { InventoryView, type InventoryStockItem, type StockMovementDto } from './inventory.view';

export type StockItemInput = z.infer<typeof stockItemInput>;
export type StockMovementInput = z.infer<typeof stockMovementInput>;

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: InventoryView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
  ) {}

  async list(window?: PageWindow): Promise<StockItem[]> {
    await this.meta.load();
    const rows = await this.prisma.stockItem.findMany({ where: { farmId: Context.farmId() }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], ...window });
    return this.toDtos(this.prisma, rows);
  }

  async get(id: string): Promise<StockItem & { movements: StockMovementDto[] }> {
    await this.meta.load();
    const farmId = Context.farmId();
    const it = (await this.prisma.stockItem.findFirst({ where: { id, farmId } })) ?? notFound('Article');
    const movements = await this.prisma.stockMovement.findMany({ where: { farmId, itemId: id }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    const [dto] = await this.toDtos(this.prisma, [it]);
    return { ...dto!, movements: movements.map((m) => this.view.movement(m)) };
  }

  async create(input: StockItemInput): Promise<StockItem> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const it = await db.stockItem.create({ data: { ...created(), name: input.name, kind: input.kind, unit: input.unit, threshold: input.threshold ?? 0 } });
      await this.audit.log(db, { entityType: 'StockItem', entityId: it.id, summary: `a ajouté l’article ${it.name}`, route: '/stocks' });
      return it;
    });
    return this.view.stockItem(row, 0);
  }

  /**
   * Mouvement de stock (R-D-3) : sortie (consommation, perte, ajustement négatif) par décrément
   * conditionnel — le stock ne devient jamais négatif ; entrée par incrément. Jamais lire-puis-écrire.
   */
  async move(id: string, input: StockMovementInput): Promise<StockItem> {
    await this.meta.load();
    const farmId = Context.farmId();
    // R-D-3 : un achat entre en stock (quantité positive) ; un ajustement d'inventaire est toujours motivé.
    if (input.type === 'PURCHASE' && input.quantity < 0) unprocessable('VALIDATION_FAILED', 'Un achat ajoute au stock : quantité positive');
    if (input.type === 'ADJUSTMENT' && !input.note?.trim()) unprocessable('VALIDATION_FAILED', 'Indiquez le motif de l’ajustement d’inventaire');
    const qty = input.type === 'CONSUMPTION' || input.type === 'LOSS' ? -Math.abs(input.quantity) : input.quantity;
    const row = await this.prisma.tx(async (db) => {
      const it = (await db.stockItem.findFirst({ where: { id, farmId }, select: { id: true, name: true } })) ?? notFound('Article');
      await this.apply(db, id, qty);
      await db.stockMovement.create({
        data: { ...created(), itemId: id, date: fromLocal(input.date), type: input.type, quantity: qty, costMinor: input.costMinor ?? null, note: input.note ?? null },
      });
      await this.audit.log(db, {
        entityType: 'StockMovement',
        entityId: id,
        summary: `a noté ${Math.abs(qty)} ${it.name} (${input.type === 'PURCHASE' ? 'achat' : 'sortie'})`,
        route: '/stocks',
        action: 'ACTION',
      });
      return db.stockItem.findFirstOrThrow({ where: { id, farmId } });
    });
    const [dto] = await this.toDtos(this.prisma, [row]);
    return dto!;
  }

  /** Applique un delta signé à la quantité ; 409 si une sortie dépasse le stock (écriture conditionnelle). */
  async apply(db: Db, id: string, delta: number): Promise<void> {
    const farmId = Context.farmId();
    if (delta < 0) {
      const r = await db.stockItem.updateMany({ where: { id, farmId, quantity: { gte: -delta } }, data: { quantity: { decrement: -delta }, ...touched() } });
      if (r.count !== 1) conflict('INSUFFICIENT_AVAILABLE', 'Stock insuffisant');
    } else {
      const r = await db.stockItem.updateMany({ where: { id, farmId }, data: { quantity: { increment: delta }, ...touched() } });
      if (r.count !== 1) notFound('Article');
    }
  }

  /** DTO avec consommation moyenne sur 30 jours (une seule requête groupée). */
  async toDtos(db: Db | PrismaService, rows: StockItemRow[]): Promise<InventoryStockItem[]> {
    if (rows.length === 0) return [];
    const since = addDays(await this.time.today(), -30);
    const used = await db.stockMovement.groupBy({
      by: ['itemId'],
      where: { farmId: Context.farmId(), itemId: { in: rows.map((r) => r.id) }, type: 'CONSUMPTION', date: { gte: fromLocal(since) } },
      _sum: { quantity: true },
    });
    const byItem = new Map(used.map((u) => [u.itemId, -Number(u._sum.quantity ?? 0)]));
    return rows.map((r) => this.view.stockItem(r, byItem.get(r.id) ?? 0));
  }
}
