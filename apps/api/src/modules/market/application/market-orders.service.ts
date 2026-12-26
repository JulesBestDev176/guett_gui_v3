import { Injectable } from '@nestjs/common';
import type { CheckoutData, MarketOrderView, MoveOrderInput, OrderAccessInput, ReviewInput, SellerOrder } from '@guettgui/contracts';
import { canMoveMarketOrder, holdsMarketStock, type MarketOrderStatus } from '@guettgui/domain';
import { randomInt } from 'node:crypto';
import { loadConfig } from '../../../config';
import { AuditService, touched } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { MetaService, checkVersion } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { MarketView, OPEN_SHOP, ORDER_INCLUDE, type OrderRow } from './market.view';

/** Sans 0, O, 1, I ni L : le numéro se dicte au téléphone. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const orderCode = () => `NG-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
const isDuplicate = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/** Commandes passées en ligne : prix figés, stock pris à la confirmation (R-BT-4 à R-BT-8). */
@Injectable()
export class MarketOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityFacade,
    private readonly view: MarketView,
    private readonly metas: MetaService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Une commande par boutique, toutes ou aucune. Rejouer la même clé rend les commandes déjà créées (R-BT-4). */
  async checkout(input: CheckoutData, checkoutKey: string): Promise<MarketOrderView[]> {
    const phone = this.phone(input.phone);
    const replay = await this.replay(checkoutKey, phone);
    if (replay) return replay;
    try {
      return await this.prisma.tx(async (db) => {
        const out: MarketOrderView[] = [];
        for (const part of input.orders) out.push(this.view.order(await this.place(db, input, part, phone, checkoutKey)));
        return out;
      });
    } catch (e) {
      // Deux envois simultanés de la même demande : le second reçoit le résultat du premier.
      const first = isDuplicate(e) ? await this.replay(checkoutKey, phone) : null;
      if (first) return first;
      throw e;
    }
  }

  private async replay(checkoutKey: string, phone: string): Promise<MarketOrderView[] | null> {
    const rows = await this.prisma.marketOrder.findMany({ where: { checkoutKey }, include: ORDER_INCLUDE, orderBy: { createdAt: 'asc' } });
    if (!rows.length) return null;
    if (rows.some((o) => o.phone !== phone)) conflict('IDEMPOTENCY_CONFLICT', 'Cette clé a déjà servi pour une autre commande');
    return rows.map((o) => this.view.order(o));
  }

  private async place(db: Db, input: CheckoutData, part: CheckoutData['orders'][number], phone: string, checkoutKey: string): Promise<OrderRow> {
    const shop = await db.shop.findFirst({ where: { id: part.shopId, ...OPEN_SHOP }, include: { zones: { where: { active: true } } } });
    if (!shop) unprocessable('INVALID_STATE', 'Cette boutique ne prend plus de commandes');
    const zone = part.zoneId ? shop.zones.find((z) => z.id === part.zoneId) : null;
    if (part.zoneId && !zone) unprocessable('INVALID_STATE', `${shop.name} ne livre plus dans cette zone`);
    if (!shop.paymentCodes.includes(input.paymentCode)) unprocessable('VALIDATION_FAILED', `${shop.name} n’accepte pas ce moyen de paiement`);
    const methods = await this.identity.countryPaymentMethods(shop.countryCode);
    const listings = new Map((await db.listing.findMany({ where: { id: { in: part.lines.map((l) => l.listingId) }, shopId: shop.id, status: 'ACTIVE' } })).map((l) => [l.id, l]));
    const lines = part.lines.map(({ listingId, quantity }) => {
      const l = listings.get(listingId);
      if (!l) unprocessable('INVALID_STATE', `Une annonce de ${shop.name} n’est plus en vente`);
      if (l.stock < quantity) conflict('INSUFFICIENT_AVAILABLE', `${l.title} : il en reste ${l.stock}`);
      return { farmId: shop.farmId, listingId, title: l.title, detail: l.detail, unitPriceMinor: l.priceMinor, quantity };
    });
    const subtotalMinor = lines.reduce((t, l) => t + l.unitPriceMinor * l.quantity, 0);
    const feeMinor = zone?.feeMinor ?? 0;
    const totalMinor = subtotalMinor + feeMinor;
    if (totalMinor > 2_147_483_647) unprocessable('VALIDATION_FAILED', 'Montant trop élevé : appelez l’éleveur');
    if (totalMinor !== part.expectedTotalMinor) conflict('INVALID_STATE', `Un prix a changé chez ${shop.name} : vérifiez votre panier`);
    const buyerId = Context.maybe()?.userId ?? null;
    return db.marketOrder.create({
      data: {
        farmId: shop.farmId, shopId: shop.id, code: orderCode(), checkoutKey, buyerId, customerName: input.customerName, phone,
        region: zone ? input.region : '', address: zone ? input.address : '', note: input.note || null,
        paymentCode: input.paymentCode, paymentLabel: methods.find((m) => m.code === input.paymentCode)?.label ?? input.paymentCode,
        zoneName: zone?.name ?? null, subtotalMinor, feeMinor, totalMinor, currencyCode: shop.currencyCode, createdBy: buyerId, updatedBy: buyerId,
        lines: { create: lines }, events: { create: { farmId: shop.farmId, status: 'PLACED', byBuyer: true, actorId: buyerId } },
      },
      include: ORDER_INCLUDE,
    });
  }

  /** R-BT-7 : le numéro seul ne suffit pas, il faut aussi le téléphone donné à la commande. */
  async lookup(input: OrderAccessInput): Promise<MarketOrderView> {
    return this.view.order(await this.owned(input));
  }

  private async owned(input: OrderAccessInput): Promise<OrderRow> {
    const phone = this.identity.phoneIn(loadConfig().MARKET_COUNTRY, input.phone);
    const order = phone ? await this.prisma.marketOrder.findFirst({ where: { code: input.code.toUpperCase(), phone }, include: ORDER_INCLUDE }) : null;
    return order ?? notFound('Commande');
  }

  /** L'acheteur annule tant que l'éleveur n'a pas confirmé (R-BT-6). */
  async cancelByBuyer(input: OrderAccessInput): Promise<MarketOrderView> {
    const { id, farmId } = await this.owned(input);
    await this.prisma.tx(async (db) => {
      const done = await db.marketOrder.updateMany({ where: { id, status: 'PLACED' }, data: { status: 'CANCELLED', cancelReason: 'Annulée par l’acheteur', updatedAt: this.clock.now(), version: { increment: 1 } } });
      if (!done.count) conflict('INVALID_STATE', 'L’éleveur a déjà traité cette commande : appelez-le');
      await db.marketOrderEvent.create({ data: { farmId, orderId: id, status: 'CANCELLED', byBuyer: true, actorId: Context.maybe()?.userId ?? null } });
    });
    return this.lookup(input);
  }

  /** Un avis par commande livrée (R-BT-8). */
  async review(input: ReviewInput): Promise<MarketOrderView> {
    const o = await this.owned(input);
    if (o.status !== 'DELIVERED') conflict('INVALID_STATE', 'Vous pourrez donner votre avis après la livraison');
    try {
      await this.prisma.review.create({ data: { farmId: o.farmId, shopId: o.shopId, orderId: o.id, rating: input.rating, body: input.body ?? '', authorName: o.customerName.split(' ')[0] ?? o.customerName } });
    } catch (e) {
      if (isDuplicate(e)) conflict('INVALID_STATE', 'Vous avez déjà donné votre avis');
      throw e;
    }
    return this.lookup(input);
  }

  async ofBuyer(userId: string): Promise<MarketOrderView[]> {
    const rows = await this.prisma.marketOrder.findMany({ where: { buyerId: userId }, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, take: 200 });
    return rows.map((o) => this.view.order(o));
  }

  // ---- Vendeur ----

  async ofSeller(): Promise<SellerOrder[]> {
    await this.metas.load();
    const rows = await this.prisma.marketOrder.findMany({ where: { farmId: Context.farmId() }, include: ORDER_INCLUDE, orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map((o) => this.view.sellerOrder(o));
  }

  /** Avance ou annule une commande ; la confirmation prend le stock, l'annulation le rend (R-BT-5). */
  async move(id: string, input: MoveOrderInput): Promise<SellerOrder> {
    const farmId = Context.farmId();
    await this.prisma.tx(async (db) => {
      const order = await db.marketOrder.findFirst({ where: { id, farmId }, include: { lines: true } });
      if (!order) notFound('Commande');
      checkVersion(order);
      const from = order.status as MarketOrderStatus;
      if (!canMoveMarketOrder(from, input.status, !order.zoneName)) conflict('INVALID_STATE', 'Cette commande a déjà changé d’étape');
      const now = this.clock.now();
      const moved = await db.marketOrder.updateMany({
        where: { id, farmId, status: from },
        data: { ...touched(), status: input.status, ...(input.status === 'CANCELLED' ? { cancelReason: input.reason || 'Refusée par l’éleveur' } : {}), ...(input.status === 'DELIVERED' ? { deliveredAt: now } : {}) },
      });
      if (!moved.count) conflict('INVALID_STATE', 'Cette commande vient de changer d’étape');
      // Toujours dans le même ordre : deux confirmations simultanées ne se bloquent pas l'une l'autre.
      const lines = [...order.lines].sort((a, b) => a.listingId.localeCompare(b.listingId));
      if (input.status === 'CONFIRMED') {
        for (const l of lines) {
          const taken = await db.listing.updateMany({ where: { id: l.listingId, farmId, stock: { gte: l.quantity } }, data: { stock: { decrement: l.quantity } } });
          if (!taken.count) conflict('INSUFFICIENT_AVAILABLE', `${l.title} : stock insuffisant pour confirmer`);
        }
      } else if (input.status === 'CANCELLED' && holdsMarketStock(from)) {
        for (const l of lines) await db.listing.updateMany({ where: { id: l.listingId, farmId }, data: { stock: { increment: l.quantity } } });
      }
      await db.marketOrderEvent.create({ data: { farmId, orderId: id, status: input.status, actorId: Context.userId() } });
      await this.audit.log(db, { entityType: 'MarketOrder', entityId: id, action: 'ACTION', summary: `${VERBS[input.status]} la commande en ligne ${order.code}`, reason: input.reason ?? null });
    });
    await this.metas.load();
    return this.view.sellerOrder(await this.prisma.marketOrder.findFirstOrThrow({ where: { id, farmId }, include: ORDER_INCLUDE }));
  }

  private phone(raw: string): string {
    return this.identity.phoneIn(loadConfig().MARKET_COUNTRY, raw) ?? unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
  }
}

const VERBS: Record<MoveOrderInput['status'], string> = { CONFIRMED: 'a confirmé', READY: 'a préparé', SHIPPED: 'a envoyé', DELIVERED: 'a livré', CANCELLED: 'a annulé' };
