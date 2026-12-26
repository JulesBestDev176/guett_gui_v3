import { Injectable } from '@nestjs/common';
import type { AdminListing, AdminMarketOverview, AdminMessage, AdminShop, ListingStatus, MarketOrderView, SellerCustomer } from '@guettgui/contracts';
import { searchable } from '@guettgui/domain';
import { AuditService, touched } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { conflict, notFound } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { LISTING_INCLUDE, MarketView, ORDER_INCLUDE } from './market.view';
import { pageNumber } from './catalog.service';

const PAGE = 50;
export interface AdminPage<T> { items: T[]; total: number; page: number; pageSize: number }

/** Administration de la place de marché : réservée à la plateforme (R-BT-10). Ne lit que les données de la boutique en ligne. */
@Injectable()
export class MarketAdminService {
  constructor(private readonly prisma: PrismaService, private readonly view: MarketView, private readonly audit: AuditService, private readonly clock: Clock) {}

  async overview(): Promise<AdminMarketOverview> {
    const [pending, shops, listings, orders, messages, top] = await Promise.all([
      this.prisma.shop.findMany({ where: { reviewedAt: null }, orderBy: { createdAt: 'asc' }, take: 20 }),
      this.prisma.shop.count(),
      this.prisma.listing.count({ where: { status: 'ACTIVE' } }),
      this.prisma.marketOrder.aggregate({ where: { status: { not: 'CANCELLED' } }, _count: true, _sum: { totalMinor: true } }),
      this.prisma.marketMessage.count({ where: { handledAt: null } }),
      this.prisma.marketOrder.groupBy({ by: ['shopId'], where: { status: { not: 'CANCELLED' } }, _sum: { totalMinor: true }, orderBy: { _sum: { totalMinor: 'desc' } }, take: 5 }),
    ]);
    const best = await this.rows(await this.prisma.shop.findMany({ where: { id: { in: top.map((t) => t.shopId) } } }));
    return { pending: await this.rows(pending), shops, listings, orders: orders._count, amountMinor: orders._sum.totalMinor ?? 0, messages, top: best.sort((a, b) => b.amountMinor - a.amountMinor) };
  }

  async shops(q?: string, page?: string): Promise<AdminPage<AdminShop>> {
    const where: Prisma.ShopWhereInput = { AND: words(q).map((w) => ({ search: { contains: w } })) };
    const n = pageNumber(page);
    const [rows, total] = await Promise.all([this.prisma.shop.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (n - 1) * PAGE, take: PAGE }), this.prisma.shop.count({ where })]);
    return { items: await this.rows(rows), total, page: n, pageSize: PAGE };
  }

  private async rows(shops: Array<Prisma.ShopGetPayload<object>>): Promise<AdminShop[]> {
    const [cards, amounts, farms] = await Promise.all([
      this.view.shops(shops),
      this.prisma.marketOrder.groupBy({ by: ['shopId'], where: { shopId: { in: shops.map((s) => s.id) }, status: { not: 'CANCELLED' } }, _sum: { totalMinor: true } }),
      this.prisma.shop.findMany({ where: { id: { in: shops.map((s) => s.id) } }, select: { id: true, farm: { select: { marketOnly: true } } } }),
    ]);
    const amount = new Map(amounts.map((a) => [a.shopId, a._sum.totalMinor ?? 0]));
    const only = new Map(farms.map((f) => [f.id, f.farm.marketOnly]));
    return shops.map((s, i) => ({ ...cards[i]!, phone: s.phone, createdAt: s.createdAt.toISOString(), reviewed: !!s.reviewedAt, suspendedReason: s.suspendedAt ? (s.suspendReason ?? '') : null, marketOnly: only.get(s.id) ?? false, amountMinor: amount.get(s.id) ?? 0 }));
  }

  async review(id: string, verified: boolean): Promise<AdminShop> {
    const now = this.clock.now();
    return this.change(id, { reviewedAt: now, verifiedAt: verified ? now : null }, verified ? 'a vérifié la boutique en ligne' : 'n’a pas vérifié la boutique en ligne');
  }

  async suspend(id: string, reason: string): Promise<AdminShop> {
    return this.change(id, { suspendedAt: this.clock.now(), suspendReason: reason }, 'a suspendu la boutique en ligne', reason);
  }

  async resume(id: string): Promise<AdminShop> {
    return this.change(id, { suspendedAt: null, suspendReason: null }, 'a rouvert la boutique en ligne');
  }

  private async change(id: string, data: Prisma.ShopUpdateManyMutationInput, summary: string, reason?: string): Promise<AdminShop> {
    const shop = await this.prisma.tx(async (db) => {
      const s = await db.shop.findUnique({ where: { id } });
      if (!s) notFound('Boutique');
      await db.shop.updateMany({ where: { id }, data: { ...data, ...touched() } });
      await this.audit.log(db, { entityType: 'Shop', entityId: id, action: 'ACTION', summary, reason: reason ?? null }, Context.userId(), s.farmId);
      return db.shop.findUniqueOrThrow({ where: { id } });
    });
    return (await this.rows([shop]))[0]!;
  }

  async listings(q?: string, page?: string): Promise<AdminPage<AdminListing>> {
    const where: Prisma.ListingWhereInput = { status: { not: 'ARCHIVED' }, AND: words(q).map((w) => ({ OR: [{ search: { contains: w } }, { shop: { search: { contains: w } } }] })) };
    const n = pageNumber(page);
    const [rows, total] = await Promise.all([this.prisma.listing.findMany({ where, include: LISTING_INCLUDE, orderBy: { createdAt: 'desc' }, skip: (n - 1) * PAGE, take: PAGE }), this.prisma.listing.count({ where })]);
    return { items: rows.map((l) => ({ ...this.view.listing(l), status: l.status as ListingStatus })), total, page: n, pageSize: PAGE };
  }

  async block(id: string, blocked: boolean): Promise<AdminListing> {
    const row = await this.prisma.tx(async (db) => {
      const l = await db.listing.findUnique({ where: { id } });
      if (!l) notFound('Annonce');
      const done = await db.listing.updateMany({ where: { id, status: blocked ? { in: ['ACTIVE', 'HIDDEN'] } : 'BLOCKED' }, data: { status: blocked ? 'BLOCKED' : 'ACTIVE', ...touched() } });
      if (!done.count) conflict('INVALID_STATE', 'Cette annonce a déjà changé d’état');
      await this.audit.log(db, { entityType: 'Listing', entityId: id, action: 'ACTION', summary: `${blocked ? 'a retiré du site' : 'a remis sur le site'} l’annonce ${l.title}` }, Context.userId(), l.farmId);
      return db.listing.findUniqueOrThrow({ where: { id }, include: LISTING_INCLUDE });
    });
    return { ...this.view.listing(row), status: row.status as ListingStatus };
  }

  async orders(q?: string, page?: string): Promise<AdminPage<MarketOrderView>> {
    const text = asText(q).trim().slice(0, 60);
    const digits = text.replace(/\D/g, '');
    const where: Prisma.MarketOrderWhereInput = text
      ? { OR: [{ code: { contains: text.toUpperCase() } }, { customerName: { contains: text, mode: 'insensitive' } }, { shop: { search: { contains: searchable(text) } } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] }
      : {};
    const n = pageNumber(page);
    const [rows, total] = await Promise.all([this.prisma.marketOrder.findMany({ where, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, skip: (n - 1) * PAGE, take: PAGE }), this.prisma.marketOrder.count({ where })]);
    return { items: rows.map((o) => this.view.order(o)), total, page: n, pageSize: PAGE };
  }

  /** Acheteurs regroupés par téléphone, les plus gros volumes d'abord. */
  async buyers(): Promise<SellerCustomer[]> {
    const groups = await this.prisma.marketOrder.groupBy({ by: ['phone'], where: { status: { not: 'CANCELLED' } }, _count: true, _sum: { totalMinor: true }, _max: { customerName: true, region: true }, orderBy: { _sum: { totalMinor: 'desc' } }, take: 200 });
    return groups.map((g) => ({ name: g._max.customerName ?? '', phone: g.phone, place: g._max.region ?? '', orders: g._count, amountMinor: g._sum.totalMinor ?? 0 }));
  }

  async messages(): Promise<AdminMessage[]> {
    const rows = await this.prisma.marketMessage.findMany({ orderBy: [{ handledAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }], take: 200 });
    return rows.map((m) => ({ id: m.id, name: m.name, phone: m.phone, subject: m.subject, body: m.body, createdAt: m.createdAt.toISOString(), handled: !!m.handledAt }));
  }

  async handle(id: string): Promise<AdminMessage[]> {
    const done = await this.prisma.marketMessage.updateMany({ where: { id, handledAt: null }, data: { handledAt: this.clock.now(), handledBy: Context.userId() } });
    if (!done.count) notFound('Message');
    return this.messages();
  }
}

/** « ?q=a&q=b » arrive en tableau : seule une chaîne se cherche. */
const asText = (q: unknown): string => (typeof q === 'string' ? q : '');
const words = (q?: string) => searchable(asText(q).slice(0, 100)).split(' ').filter(Boolean).slice(0, 8);
