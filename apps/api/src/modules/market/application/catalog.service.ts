import { Injectable } from '@nestjs/common';
import { LISTING_SORTS, type ContactInput, type ListingPage, type ListingPublic, type ListingSort, type MarketArt, type MarketColor, type MarketConfig, type ShopCard, type ShopPublic } from '@guettgui/contracts';
import { searchable } from '@guettgui/domain';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { loadConfig } from '../../../config';
import { notFound, unprocessable } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { LISTING_INCLUDE, MarketView, OPEN_SHOP } from './market.view';

export const PAGE_SIZE = 24;
const MAX_PAGE = 1000;
const ORDER: Record<ListingSort, Prisma.ListingOrderByWithRelationInput[]> = {
  popular: [{ views: 'desc' }, { id: 'desc' }],
  recent: [{ id: 'desc' }],
  'price-asc': [{ priceMinor: 'asc' }, { id: 'desc' }],
  'price-desc': [{ priceMinor: 'desc' }, { id: 'desc' }],
};

export interface ListingQuery {
  q?: string;
  category?: string;
  region?: string;
  max?: string;
  inStock?: string;
  sort?: string;
  page?: string;
}

export function pageNumber(page?: string): number {
  const n = Number(page ?? 1);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PAGE) unprocessable('VALIDATION_FAILED', 'Page invalide');
  return n;
}

/** Lecture publique : exception voulue à la règle « une requête, un élevage » (ADR 0015). Aucune donnée de gestion n'en sort. */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly view: MarketView) {}

  async config(): Promise<MarketConfig> {
    const country = await this.identity.country(loadConfig().MARKET_COUNTRY);
    const [currencies, categories, counts] = await Promise.all([
      this.identity.currencies(),
      this.prisma.marketCategory.findMany({ where: { active: true }, orderBy: { sort: 'asc' } }),
      this.prisma.listing.groupBy({ by: ['categoryCode'], where: { status: 'ACTIVE', shop: OPEN_SHOP }, _count: true }),
    ]);
    const count = new Map(counts.map((c) => [c.categoryCode, c._count]));
    const currency = currencies.find((c) => c.code === country.defaultCurrency) ?? { code: country.defaultCurrency, minorUnits: 2, displaySymbol: country.defaultCurrency };
    const methods = country.paymentMethods as Array<{ code: string; label: string }>;
    return {
      phoneCodes: this.identity.phoneCodes,
      country: { code: country.countryCode, name: country.name, phonePrefix: `+${getCountryCallingCode(country.countryCode as CountryCode)}`, phoneExample: country.phoneExample, locale: country.defaultLocale },
      currency,
      regions: country.regions as string[],
      paymentMethods: methods.map((m) => ({ code: m.code, label: m.label })),
      categories: categories.map((c) => ({ code: c.code, label: c.label, color: c.color as MarketColor, art: c.art as MarketArt, listings: count.get(c.code) ?? 0 })),
    };
  }

  async listings(input: ListingQuery): Promise<ListingPage> {
    const page = pageNumber(input.page);
    const sort = (input.sort ?? 'popular') as ListingSort;
    const max = input.max ? Number(input.max) : null;
    if (!LISTING_SORTS.includes(sort) || (max !== null && (!Number.isSafeInteger(max) || max < 0 || max > 2_147_483_647))) unprocessable('VALIDATION_FAILED', 'Filtre invalide');
    const words = searchable(input.q?.slice(0, 100)).split(' ').filter(Boolean).slice(0, 8);
    const where: Prisma.ListingWhereInput = {
      status: 'ACTIVE',
      shop: { ...OPEN_SHOP, ...(input.region ? { region: input.region } : {}) },
      ...(input.category ? { categoryCode: input.category } : {}),
      ...(max !== null ? { priceMinor: { lte: max } } : {}),
      ...(input.inStock === 'true' ? { stock: { gt: 0 } } : {}),
      AND: words.map((w) => ({ OR: [{ search: { contains: w } }, { shop: { search: { contains: w } } }] })),
    };
    const [rows, total] = await Promise.all([
      this.prisma.listing.findMany({ where, include: LISTING_INCLUDE, orderBy: ORDER[sort], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      this.prisma.listing.count({ where }),
    ]);
    return { items: rows.map((l) => this.view.listing(l)), total, page, pageSize: PAGE_SIZE };
  }

  async listing(id: string): Promise<ListingPublic> {
    const l = await this.prisma.listing.findFirst({ where: { id, status: 'ACTIVE', shop: OPEN_SHOP }, include: LISTING_INCLUDE });
    if (!l) notFound('Annonce');
    await this.prisma.listing.updateMany({ where: { id }, data: { views: { increment: 1 } } });
    const [seller, lastReviews, similar] = await Promise.all([
      this.seller({ id: l.shopId }),
      this.view.reviews({ order: { lines: { some: { listingId: id } } } }, 6),
      this.prisma.listing.findMany({ where: { id: { not: id }, status: 'ACTIVE', shop: OPEN_SHOP, OR: [{ categoryCode: l.categoryCode }, { shopId: l.shopId }] }, include: LISTING_INCLUDE, orderBy: ORDER.popular, take: 4 }),
    ]);
    return { ...this.view.listing(l), about: l.about, seller, lastReviews, similar: similar.map((x) => this.view.listing(x)) };
  }

  /** Annonces du panier ou des favoris, telles qu'elles sont maintenant ; celles qui ne sont plus en ligne manquent. */
  async listingsById(ids: string[]) {
    const rows = await this.prisma.listing.findMany({ where: { id: { in: ids }, status: 'ACTIVE', shop: OPEN_SHOP }, include: LISTING_INCLUDE });
    return ids.flatMap((id) => rows.filter((r) => r.id === id).map((r) => this.view.listing(r)));
  }

  async shops(input: { q?: string; region?: string; verified?: string }): Promise<ShopCard[]> {
    const words = searchable(input.q?.slice(0, 100)).split(' ').filter(Boolean).slice(0, 8);
    const rows = await this.prisma.shop.findMany({
      where: { ...OPEN_SHOP, ...(input.region ? { region: input.region } : {}), ...(input.verified === 'true' ? { verifiedAt: { not: null } } : {}), AND: words.map((w) => ({ search: { contains: w } })) },
      orderBy: [{ verifiedAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: 200,
    });
    return this.view.shops(rows);
  }

  async shop(slug: string): Promise<ShopPublic> {
    const seller = await this.seller({ slug });
    const [items, lastReviews] = await Promise.all([
      this.prisma.listing.findMany({ where: { shopId: seller.id, status: 'ACTIVE' }, include: LISTING_INCLUDE, orderBy: ORDER.popular, take: 200 }),
      this.view.reviews({ shopId: seller.id }, 6),
    ]);
    return { ...seller, items: items.map((l) => this.view.listing(l)), lastReviews };
  }

  private async seller(where: { id: string } | { slug: string }): Promise<Omit<ShopPublic, 'items' | 'lastReviews'>> {
    const s = await this.prisma.shop.findFirst({ where: { ...where, ...OPEN_SHOP }, include: { zones: { where: { active: true }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] } } });
    if (!s) notFound('Boutique');
    const [card] = await this.view.shops([s]);
    return { ...card!, about: s.about, phone: s.phone, since: s.createdAt.toISOString(), zones: s.zones.map((z) => this.view.zone(z)), paymentCodes: s.paymentCodes };
  }

  async photo(id: string): Promise<{ mime: string; data: Uint8Array }> {
    return (await this.prisma.listingPhoto.findUnique({ where: { id }, select: { mime: true, data: true } })) ?? notFound('Photo');
  }

  async contact(input: ContactInput): Promise<{ sent: true }> {
    const phone = this.identity.phoneIn(loadConfig().MARKET_COUNTRY, input.phone);
    if (!phone) unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
    await this.prisma.marketMessage.create({ data: { ...input, phone } });
    return { sent: true };
  }
}
