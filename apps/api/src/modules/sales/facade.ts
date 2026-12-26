import { Injectable } from '@nestjs/common';
import type { LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { FarmTime } from '../../core/farm-time.service';
import { fromLocal, toLocal } from '../../core/dates';
import { PrismaService } from '../../core/prisma.service';
import { BreedingFacade } from '../breeding/facade';
import { AvailabilityService } from './application/availability.service';
import { ORDER_INCLUDE, orderTotals } from './application/sales.view';

/** Ce que les autres modules (argent, aujourd'hui, bilans) peuvent demander aux ventes. */
@Injectable()
export class SalesFacade {
  constructor(private readonly prisma: PrismaService, private readonly breeding: BreedingFacade, private readonly availability: AvailabilityService, private readonly time: FarmTime) {}

  /** Ce qui est disponible à la vente aujourd'hui, au prix de la grille (jamais une prévision). */
  async readyToSell(): Promise<Array<{ title: string; detail: string; stock: number; priceMinor: number | null }>> {
    const today = await this.time.today();
    const breeds = (await this.breeding.breeds()).filter((b) => b.active);
    const rows = await Promise.all(breeds.map((b) => this.availability.availabilityFor(b.id, today)));
    return rows.flatMap((list, i) => list.map((r) => ({ title: breeds[i]!.name, detail: r.label, stock: Math.max(0, r.certain - r.reserved), priceMinor: r.unitPriceMinor }))).filter((r) => r.stock > 0);
  }

  /** Paiements non annulés du mois `YYYY-MM` (montant, encaissé par). */
  async paymentsInRange(from: string, to: string): Promise<Array<{ amountMinor: number; receivedBy: string | null }>> {
    const rows = await this.prisma.payment.findMany({ where: { farmId: Context.farmId(), cancelledAt: null, date: { gte: fromLocal(from), lte: fromLocal(to) } }, select: { amountMinor: true, createdBy: true } });
    return rows.map((p) => ({ amountMinor: p.amountMinor, receivedBy: p.createdBy }));
  }

  async cashPayments(opening: Date, date: Date, until: Date) {
    const farmId = Context.farmId();
    return this.prisma.payment.findMany({
      where: { farmId, cancelledAt: null, method: { farmId, code: 'CASH' },
        date: { gte: date, lte: until }, createdAt: { gt: opening } },
      select: { id: true, date: true, createdAt: true, amountMinor: true, order: { select: { code: true } } },
    });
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
  async deliveredByBreed(from: LocalDate, to: LocalDate): Promise<Map<string, { amount: number; birds: number }>> {
    const farmId = Context.farmId();
    const lines = await this.prisma.deliveryLine.findMany({
      where: { farmId, delivery: { date: { gte: fromLocal(from), lte: fromLocal(to) }, order: { status: { not: 'CANCELLED' } } } },
      select: { quantity: true, orderLine: { select: { breedId: true, product: true, unitPriceMinor: true } } },
    });
    const out = new Map<string, { amount: number; birds: number }>();
    for (const { orderLine, quantity } of lines) {
      const value = out.get(orderLine.breedId) ?? { amount: 0, birds: 0 };
      value.amount += quantity * orderLine.unitPriceMinor;
      if (orderLine.product === 'BIRD') value.birds += quantity;
      out.set(orderLine.breedId, value);
    }
    return out;
  }
}
