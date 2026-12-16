import { Injectable } from '@nestjs/common';
import type { ActorRef, StockItem } from '@guettgui/contracts';
import { toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { StockItem as StockItemRow, StockMovement as StockMovementRow } from '../../../generated/prisma/client';

export type InventoryStockItem = StockItem & {
  quantity: number;
  threshold: number;
  dailyUse: number | null;
  daysLeft: number | null;
  low: boolean;
};

export interface StockMovementDto {
  id: string;
  date: string;
  type: StockMovementRow['type'];
  quantity: number;
  by: ActorRef;
}

/** Lignes Prisma → DTO `StockItem` (même forme que le mode démo, views.ts#stockItem). */
@Injectable()
export class InventoryView {
  constructor(private readonly meta: MetaService) {}

  /** `used30` : quantité consommée sur les 30 derniers jours (positive). */
  stockItem(s: StockItemRow, used30: number): InventoryStockItem {
    const qty = Number(s.quantity);
    const threshold = Number(s.threshold);
    const daily = used30 > 0 ? used30 / 30 : null;
    return {
      id: s.id,
      name: s.name,
      kind: s.kind,
      unit: s.unit,
      pendingCount: 0,
      openCount: Number.isInteger(qty) ? qty : 0,
      openQty: ['KG', 'G', 'L', 'ML'].includes(s.unit) ? qty : null,
      units: [],
      quantity: qty,
      threshold,
      dailyUse: daily,
      daysLeft: daily ? Math.floor(qty / daily) : null,
      low: qty <= threshold,
      meta: this.meta.meta(s),
    };
  }

  movement(m: StockMovementRow): StockMovementDto {
    return { id: m.id, date: toLocal(m.date), type: m.type, quantity: Number(m.quantity), by: this.meta.actor(m.createdBy) };
  }
}
