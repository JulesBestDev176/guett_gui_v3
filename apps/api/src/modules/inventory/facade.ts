import { Injectable } from '@nestjs/common';
import { CONTINUOUS_UNITS, type ContinuousUnit, type StockItem } from '@guettgui/contracts';
import { created } from '../../core/audit.service';
import { Context } from '../../core/context';
import { fromLocal } from '../../core/dates';
import { notFound, unprocessable } from '../../core/errors';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { InventoryService, type StockItemInput } from './application/inventory.service';

/** Ce que les autres modules ont le droit de demander au module stocks (C-A-9). */
@Injectable()
export class InventoryFacade {
  constructor(private readonly prisma: PrismaService, private readonly inventory: InventoryService, private readonly meta: MetaService) {}

  /** Vérifie qu'un article existe dans l'élevage courant (404 sinon). */
  async requireItem(db: Db, stockItemId: string): Promise<{ id: string; name: string; kind: StockItem['kind']; unit: StockItem['unit'] }> {
    return (await db.stockItem.findFirst({ where: { id: stockItemId, farmId: Context.farmId() }, select: { id: true, name: true, kind: true, unit: true } })) ?? notFound('Article');
  }

  createForPurchase(db: Db, input: StockItemInput) {
    return db.stockItem.create({ data: { ...created(), ...input, threshold: input.threshold ?? 0 } });
  }

  /** Entrée en stock liée à une dépense d'achat, dans la transaction de l'appelant (R-D-4). */
  async purchase(db: Db, p: { stockItemId: string; date: string; quantity: number; costMinor: number; expenseId: string }): Promise<void> {
    const item = await this.requireItem(db, p.stockItemId);
    if (!CONTINUOUS_UNITS.includes(item.unit as ContinuousUnit) && (!Number.isInteger(p.quantity) || p.quantity > 10000)) {
      unprocessable('VALIDATION_FAILED', 'Indiquez un nombre entier de 1 à 10 000 unités');
    }
    await this.inventory.apply(db, p.stockItemId, p.quantity);
    await db.stockMovement.create({
      data: { ...created(), itemId: p.stockItemId, date: fromLocal(p.date), type: 'PURCHASE', quantity: Math.abs(p.quantity), costMinor: p.costMinor, expenseId: p.expenseId, note: null },
    });
  }

  /** Articles dont le stock est au seuil ou en dessous (alerte « stock bas »). */
  async lowStock(): Promise<StockItem[]> {
    await this.meta.load();
    const rows = await this.prisma.stockItem.findMany({ where: { farmId: Context.farmId() }, orderBy: { createdAt: 'asc' } });
    return (await this.inventory.toDtos(this.prisma, rows)).filter((s) => s.low);
  }
}
