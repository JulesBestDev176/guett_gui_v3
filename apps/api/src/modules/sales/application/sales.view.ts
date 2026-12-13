import { Injectable } from '@nestjs/common';
import type { Customer as CustomerDto, Order as OrderDto, OrderLine as OrderLineDto, PriceItemDto } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { iso, toLocal } from '../../../core/dates';
import { MetaService } from '../../../core/meta.service';
import type { Db } from '../../../core/prisma.service';
import type { PrismaService } from '../../../core/prisma.service';
import type { Customer, Prisma, PriceListItem } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { FlockFacade } from '../../flock/facade';
import { IdentityFacade } from '../../identity/facade';

/** Commande avec tout ce qu'il faut pour son DTO et ses totaux. */
export const ORDER_INCLUDE = {
  customer: true,
  orderLineByOrderId: { include: { deliveryLineByOrderLineId: { select: { quantity: true } } }, orderBy: { id: 'asc' } },
  paymentByOrderId: { orderBy: { createdAt: 'asc' } },
  deliveryByOrderId: { include: { deliveryLineByDeliveryId: { select: { orderLineId: true, quantity: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.OrderInclude;
export type OrderFull = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

/** Statuts d'une commande encore ouverte (réservations actives). */
export const CLOSED_ORDER = ['CANCELLED', 'DELIVERED'] as const;

export const deliveredOfLine = (l: OrderFull['orderLineByOrderId'][number]): number => l.deliveryLineByOrderLineId.reduce((a, d) => a + d.quantity, 0);

/** Totaux d'une commande (R-V-9) : commandé, livré valorisé, payé (paiements non annulés), reste à payer. */
export function orderTotals(o: OrderFull): { totalMinor: number; deliveredMinor: number; paidMinor: number; restMinor: number } {
  const totalMinor = o.orderLineByOrderId.reduce((a, l) => a + l.quantity * l.unitPriceMinor, 0);
  const deliveredMinor = o.orderLineByOrderId.reduce((a, l) => a + deliveredOfLine(l) * l.unitPriceMinor, 0);
  const paidMinor = o.paymentByOrderId.filter((p) => !p.cancelledAt).reduce((a, p) => a + p.amountMinor, 0);
  return { totalMinor, deliveredMinor, paidMinor, restMinor: Math.max(0, totalMinor - paidMinor) };
}

/** Lignes Prisma → DTO de libs/contracts (mêmes formes que le mode démo). */
@Injectable()
export class SalesView {
  constructor(
    private readonly meta: MetaService,
    private readonly breeding: BreedingFacade,
    private readonly flock: FlockFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async orders(db: Db | PrismaService, rows: OrderFull[], today: LocalDate): Promise<OrderDto[]> {
    if (rows.length === 0) return [];
    const [breeds, brackets, methods] = await Promise.all([this.breeding.breeds(db), this.flock.brackets(), this.identity.paymentMethods(db)]);
    const breedName = new Map(breeds.map((b) => [b.id, b.name]));
    const bracketLabel = new Map(brackets.map((b) => [b.id, b.label]));
    const methodLabel = new Map(methods.map((m) => [m.id, m.label]));
    const label = (l: OrderFull['orderLineByOrderId'][number]): string => {
      const breed = breedName.get(l.breedId) ?? '';
      if (l.product === 'TABLE_EGG') return `Œufs à manger ${breed}`;
      if (l.product === 'HATCHING_EGG') return `Œufs à couver ${breed}`;
      return `${breed} ${(l.ageBracketId && bracketLabel.get(l.ageBracketId)) || ''}`.trim();
    };
    return rows.map((o) => {
      const wantedOn = toLocal(o.wantedOn);
      const t = orderTotals(o);
      const open = !(CLOSED_ORDER as readonly string[]).includes(o.status);
      const lines: OrderLineDto[] = o.orderLineByOrderId.map((l) => ({
        id: l.id, breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, label: label(l), sex: l.sex, quantity: l.quantity,
        delivered: deliveredOfLine(l), unitPriceMinor: l.unitPriceMinor, wantedOn, reservedOn: l.reservedKind ? { kind: l.reservedKind, ref: l.reservedRef } : null,
      }));
      return {
        id: o.id, code: o.code, customerId: o.customerId, customerName: o.customer.name || '—', customerPhone: o.customer.phone, status: o.status, wantedOn,
        lines,
        payments: o.paymentByOrderId.map((p) => ({
          id: p.id, date: toLocal(p.date), amountMinor: p.amountMinor, methodId: p.methodId, methodLabel: methodLabel.get(p.methodId) ?? '—',
          reference: p.reference, receivedBy: this.meta.actor(p.createdBy), cancelledAt: iso(p.cancelledAt),
        })),
        deliveries: o.deliveryByOrderId.map((d) => ({ id: d.id, date: toLocal(d.date), lines: d.deliveryLineByDeliveryId.map((x) => ({ lineId: x.orderLineId, quantity: x.quantity })), deliveredBy: this.meta.actor(d.createdBy) })),
        ...t,
        takenBy: this.meta.actor(o.createdBy), isLate: open && wantedOn < today, quickSale: o.quickSale, meta: this.meta.meta(o),
      };
    });
  }

  /** Clients avec solde (livré valorisé des commandes non annulées − paiements non annulés, R-V-9) et nombre de commandes. */
  async customers(db: Db | PrismaService, rows: Customer[]): Promise<CustomerDto[]> {
    if (rows.length === 0) return [];
    const farmId = Context.farmId();
    const ids = rows.map((c) => c.id);
    const [orders, paid, channels] = await Promise.all([
      db.order.findMany({ where: { farmId, customerId: { in: ids }, status: { not: 'CANCELLED' } }, include: ORDER_INCLUDE }),
      db.payment.groupBy({ by: ['customerId'], where: { farmId, customerId: { in: ids }, cancelledAt: null }, _sum: { amountMinor: true } }),
      this.identity.channelLabels(db),
    ]);
    return rows.map((c) => {
      const mine = orders.filter((o) => o.customerId === c.id);
      const delivered = mine.reduce((a, o) => a + orderTotals(o).deliveredMinor, 0);
      const p = paid.find((x) => x.customerId === c.id)?._sum.amountMinor ?? 0;
      return {
        id: c.id, name: c.name, phone: c.phone, zone: c.zone, channelId: c.channelId, channelLabel: (c.channelId && channels.get(c.channelId)) || null, notes: c.notes,
        balanceMinor: delivered - p, ordersCount: mine.length, meta: this.meta.meta(c),
      };
    });
  }

  price(p: PriceListItem): PriceItemDto {
    return { id: p.id, breedId: p.breedId, product: p.product, ageBracketId: p.ageBracketId, sex: p.sex, unitPriceMinor: p.unitPriceMinor, validFrom: toLocal(p.validFrom), validTo: toLocal(p.validTo), meta: this.meta.meta(p) };
  }
}
