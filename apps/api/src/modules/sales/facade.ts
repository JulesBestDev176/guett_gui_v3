import { Injectable } from '@nestjs/common';
import type { LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { fromLocal, toLocal } from '../../core/dates';
import { PrismaService } from '../../core/prisma.service';
import { monthBounds } from './application/month';
import { deliveredOfLine, ORDER_INCLUDE, orderTotals } from './application/sales.view';

/** Ce que les autres modules (argent, aujourd'hui, bilans) peuvent demander aux ventes. */
@Injectable()
export class SalesFacade {
  constructor(private readonly prisma: PrismaService) {}

  /** Paiements non annulés du mois `YYYY-MM` (montant, encaissé par). */
  async paymentsInMonth(month: string): Promise<Array<{ amountMinor: number; receivedBy: string | null }>> {
    const rows = await this.prisma.payment.findMany({ where: { farmId: Context.farmId(), cancelledAt: null, date: monthBounds(month) }, select: { amountMinor: true, createdBy: true } });
    return rows.map((p) => ({ amountMinor: p.amountMinor, receivedBy: p.createdBy }));
  }

  /** Reste à encaisser par client (commandes non annulées), clients sans reste exclus. */
  async receivables(): Promise<Array<{ customerId: string; name: string; amountMinor: number }>> {
    const orders = await this.prisma.order.findMany({ where: { farmId: Context.farmId(), status: { not: 'CANCELLED' } }, include: ORDER_INCLUDE, orderBy: { createdAt: 'asc' } });
    const out = new Map<string, { customerId: string; name: string; amountMinor: number }>();
    for (const o of orders) {
      const cur = out.get(o.customerId) ?? { customerId: o.customerId, name: o.customer.name, amountMinor: 0 };
      cur.amountMinor += orderTotals(o).restMinor;
      out.set(o.customerId, cur);
    }
    return [...out.values()].filter((x) => x.amountMinor > 0);
  }

  /** Total restant à encaisser (indicateur du jour). */
  async toCollectMinor(): Promise<number> {
    return (await this.receivables()).reduce((a, x) => a + x.amountMinor, 0);
  }

  /** Commandes ouvertes à livrer au plus tard `on` (tâches du jour). */
  async ordersToDeliver(on: LocalDate): Promise<Array<{ id: string; code: string; wantedOn: LocalDate; customerName: string }>> {
    const rows = await this.prisma.order.findMany({
      where: { farmId: Context.farmId(), status: { in: ['RESERVED', 'CONFIRMED', 'PARTIALLY_DELIVERED'] }, wantedOn: { lte: fromLocal(on) } },
      include: { customer: { select: { name: true } } },
      orderBy: [{ wantedOn: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((o) => ({ id: o.id, code: o.code, wantedOn: toLocal(o.wantedOn), customerName: o.customer.name }));
  }

  /** Ventes livrées valorisées par race (R-V-9), toutes commandes. */
  async deliveredValueByBreed(): Promise<Map<string, number>> {
    const lines = await this.prisma.orderLine.findMany({ where: { farmId: Context.farmId() }, include: { deliveryLineByOrderLineId: { select: { quantity: true } } } });
    const out = new Map<string, number>();
    for (const l of lines) out.set(l.breedId, (out.get(l.breedId) ?? 0) + deliveredOfLine(l) * l.unitPriceMinor);
    return out;
  }
}
