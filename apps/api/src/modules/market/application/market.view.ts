import { Injectable } from '@nestjs/common';
import type { ListingCard, ListingStatus, MarketArt, MarketColor, MarketOrderView, MarketZone, SellerListing, SellerOrder, ShopCard, ShopReview } from '@guettgui/contracts';
import { averageOrNull } from '@guettgui/domain';
import { MetaService } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';

const PHOTO_IDS = { select: { id: true }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] } satisfies Prisma.ListingPhotoFindManyArgs;

export const LISTING_INCLUDE = { photos: PHOTO_IDS, shop: { select: { id: true, slug: true, name: true, city: true } } } satisfies Prisma.ListingInclude;
export type ListingRow = Prisma.ListingGetPayload<{ include: typeof LISTING_INCLUDE }>;

export const ORDER_INCLUDE = {
  lines: { include: { listing: { select: { color: true, art: true, photos: { ...PHOTO_IDS, take: 1 } } } }, orderBy: { id: 'asc' } },
  events: { orderBy: { at: 'asc' } },
  review: { select: { id: true } },
  shop: { select: { id: true, slug: true, name: true, phone: true, city: true } },
} satisfies Prisma.MarketOrderInclude;
export type OrderRow = Prisma.MarketOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

/** Ce que le public voit : boutiques ouvertes, annonces en ligne. */
export const OPEN_SHOP = { suspendedAt: null } satisfies Prisma.ShopWhereInput;

type ShopRow = Prisma.ShopGetPayload<object>;

@Injectable()
export class MarketView {
  constructor(private readonly prisma: PrismaService, private readonly metas: MetaService) {}

  listing(l: ListingRow): ListingCard {
    return {
      id: l.id, title: l.title, detail: l.detail, priceMinor: l.priceMinor, stock: l.stock, categoryCode: l.categoryCode,
      color: l.color as MarketColor, art: l.art as MarketArt, photos: l.photos.map((p) => p.id), shop: l.shop,
    };
  }

  sellerListing(l: ListingRow): SellerListing {
    return { ...this.listing(l), about: l.about, status: l.status as ListingStatus, views: l.views, meta: this.metas.meta(l) };
  }

  order(o: OrderRow): MarketOrderView {
    return {
      id: o.id, code: o.code, status: o.status, createdAt: o.createdAt.toISOString(), customerName: o.customerName, phone: o.phone, region: o.region, address: o.address, note: o.note,
      paymentLabel: o.paymentLabel, zoneName: o.zoneName, subtotalMinor: o.subtotalMinor, feeMinor: o.feeMinor, totalMinor: o.totalMinor, cancelReason: o.cancelReason, reviewed: !!o.review,
      lines: o.lines.map((l) => ({ listingId: l.listingId, title: l.title, detail: l.detail, unitPriceMinor: l.unitPriceMinor, quantity: l.quantity, color: l.listing.color as MarketColor, art: l.listing.art as MarketArt, photo: l.listing.photos[0]?.id ?? null })),
      events: o.events.map((e) => ({ status: e.status, at: e.at.toISOString() })),
      shop: o.shop,
    };
  }

  sellerOrder(o: OrderRow): SellerOrder {
    return { ...this.order(o), meta: this.metas.meta(o) };
  }

  zone(z: { id: string; name: string; feeMinor: number; delay: string }): MarketZone {
    return { id: z.id, name: z.name, feeMinor: z.feeMinor, delay: z.delay };
  }

  /** Cartes de boutiques avec leur note et leur nombre d'annonces, sans requête par boutique. */
  async shops(rows: ShopRow[]): Promise<ShopCard[]> {
    const ids = rows.map((s) => s.id);
    const [ratings, listings] = await Promise.all([
      this.prisma.review.groupBy({ by: ['shopId'], where: { shopId: { in: ids } }, _sum: { rating: true }, _count: true }),
      this.prisma.listing.groupBy({ by: ['shopId'], where: { shopId: { in: ids }, status: 'ACTIVE' }, _count: true }),
    ]);
    const rating = new Map(ratings.map((r) => [r.shopId, r]));
    const count = new Map(listings.map((l) => [l.shopId, l._count]));
    return rows.map((s) => {
      const r = rating.get(s.id);
      return {
        id: s.id, slug: s.slug, name: s.name, ownerName: s.ownerName, city: s.city, region: s.region, color: s.color as MarketColor, art: s.art as MarketArt,
        verified: !!s.verifiedAt, rating: averageOrNull(r?._sum.rating ?? 0, r?._count ?? 0, 1), reviews: r?._count ?? 0, listings: count.get(s.id) ?? 0,
      };
    });
  }

  async reviews(where: Prisma.ReviewWhereInput, take: number): Promise<ShopReview[]> {
    const rows = await this.prisma.review.findMany({ where, include: { order: { select: { lines: { select: { title: true }, take: 1, orderBy: { id: 'asc' } } } } }, orderBy: { createdAt: 'desc' }, take });
    return rows.map((r) => ({ id: r.id, authorName: r.authorName, rating: r.rating, body: r.body, about: r.order.lines[0]?.title ?? '', createdAt: r.createdAt.toISOString() }));
  }
}
