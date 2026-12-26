import { Injectable } from '@nestjs/common';
import { AD_SORTS, type AdContact, type AdPage, type AdPublic, type AdReportData, type AdSort, type ContactInput, type MarketArt, type MarketColor, type MarketConfig } from '@guettgui/contracts';
import { searchable } from '@guettgui/domain';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { fromLocal } from '../../../core/dates';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { AdSettingsService } from './ad-settings.service';
import { AdView, CARD_INCLUDE, online, visible } from './ad.view';

export const PAGE_SIZE = 24;
const MAX_PAGE = 1000;
const NEWEST: Prisma.ClassifiedAdOrderByWithRelationInput[] = [{ publishedAt: 'desc' }, { id: 'desc' }];
const ORDER: Record<AdSort, Prisma.ClassifiedAdOrderByWithRelationInput[]> = {
  recent: NEWEST,
  popular: [{ views: 'desc' }, { id: 'desc' }],
  'price-asc': [{ priceMinor: 'asc' }, { id: 'desc' }],
  'price-desc': [{ priceMinor: 'desc' }, { id: 'desc' }],
};

export interface AdQuery {
  q?: string;
  category?: string;
  region?: string;
  max?: string;
  sort?: string;
  page?: string;
}

export function pageNumber(page?: string): number {
  const n = Number(page ?? 1);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PAGE) unprocessable('VALIDATION_FAILED', 'Page invalide');
  return n;
}
/** « ?q=a&q=b » arrive en tableau : seule une chaîne se cherche. */
export const searchWords = (q: unknown): string[] => searchable(typeof q === 'string' ? q.slice(0, 100) : '').split(' ').filter(Boolean).slice(0, 8);

/** Lecture publique des annonces : le numéro de l'annonceur n'est jamais dans une liste ni dans une fiche (R-PA-6). */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly settings: AdSettingsService, private readonly view: AdView) {}

  async config(): Promise<MarketConfig> {
    const { country, settings, today } = await this.settings.moment();
    const [currencies, categories, counts] = await Promise.all([
      this.identity.currencies(),
      this.prisma.marketCategory.findMany({ where: { active: true }, orderBy: { sort: 'asc' } }),
      this.prisma.classifiedAd.groupBy({ by: ['categoryCode'], where: online(today), _count: true }),
    ]);
    const count = new Map(counts.map((c) => [c.categoryCode, c._count]));
    return {
      phoneCodes: this.identity.phoneCodes,
      country: { code: country.countryCode, name: country.name, phonePrefix: `+${getCountryCallingCode(country.countryCode as CountryCode)}`, phoneExample: country.phoneExample, locale: country.defaultLocale, timezone: country.defaultTimezone },
      currency: currencies.find((c) => c.code === country.defaultCurrency) ?? { code: country.defaultCurrency, minorUnits: 2, displaySymbol: country.defaultCurrency },
      regions: country.regions as string[],
      categories: categories.map((c) => ({ code: c.code, label: c.label, labelAr: c.labelAr, color: c.color as MarketColor, art: c.art as MarketArt, ads: count.get(c.code) ?? 0 })),
      offers: this.settings.offers(settings),
      photosMax: settings.photosMax,
    };
  }

  private async open(): Promise<Prisma.ClassifiedAdWhereInput> {
    return visible(await this.settings.moment());
  }

  async list(input: AdQuery): Promise<AdPage> {
    const page = pageNumber(input.page);
    const sort = (input.sort ?? 'recent') as AdSort;
    const max = input.max ? Number(input.max) : null;
    if (!AD_SORTS.includes(sort) || (max !== null && (!Number.isSafeInteger(max) || max < 0 || max > 2_147_483_647))) unprocessable('VALIDATION_FAILED', 'Filtre invalide');
    const where: Prisma.ClassifiedAdWhereInput = {
      AND: [await this.open(), ...searchWords(input.q).map((w) => ({ search: { contains: w } }))],
      ...(input.region ? { region: input.region } : {}),
      ...(input.category ? { categoryCode: input.category } : {}),
      ...(max !== null ? { priceMinor: { lte: max } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.classifiedAd.findMany({ where, include: CARD_INCLUDE, orderBy: ORDER[sort], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      this.prisma.classifiedAd.count({ where }),
    ]);
    return { items: rows.map((a) => this.view.card(a)), total, page, pageSize: PAGE_SIZE };
  }

  async one(id: string): Promise<AdPublic> {
    const open = await this.open();
    const ad = await this.prisma.classifiedAd.findFirst({ where: { AND: [open, { id }] }, include: CARD_INCLUDE });
    if (!ad) notFound('Annonce');
    await this.count(ad, 'views');
    const others = (where: Prisma.ClassifiedAdWhereInput) => this.prisma.classifiedAd.findMany({ where: { AND: [open, { decision: 'OPEN', id: { not: id } }, where] }, include: CARD_INCLUDE, orderBy: NEWEST, take: 4 });
    const [sameSeller, similar] = await Promise.all([others({ phone: ad.phone }), others({ phone: { not: ad.phone }, categoryCode: ad.categoryCode })]);
    return { ...this.view.card(ad), about: ad.about, publishedAt: (ad.publishedAt ?? ad.createdAt).toISOString(), sameSeller: sameSeller.map((a) => this.view.card(a)), similar: similar.map((a) => this.view.card(a)) };
  }

  /** Le numéro se donne un par un, à la demande, et chaque demande est comptée (R-PA-6). */
  async contact(id: string): Promise<AdContact> {
    const { today } = await this.settings.moment();
    const ad = await this.prisma.classifiedAd.findFirst({ where: { AND: [online(today), { id }] }, select: { id: true, phone: true, categoryCode: true } });
    if (!ad) conflict('INVALID_STATE', 'Cette annonce n’est plus en ligne');
    await this.count(ad, 'contacts');
    return { phone: ad.phone };
  }

  /** Compteur de l'annonce et du jour (R-PA-11), sans lire avant d'écrire. */
  private async count({ id, categoryCode }: { id: string; categoryCode: string }, what: 'views' | 'contacts'): Promise<void> {
    const { today } = await this.settings.moment();
    const day = fromLocal(today);
    await this.prisma.classifiedAd.updateMany({ where: { id }, data: { [what]: { increment: 1 } } });
    await this.prisma.marketDay.upsert({ where: { day_categoryCode: { day, categoryCode } }, create: { day, categoryCode, [what]: 1 }, update: { [what]: { increment: 1 } } });
  }

  async report(id: string, input: AdReportData): Promise<{ sent: true }> {
    const ad = await this.prisma.classifiedAd.findFirst({ where: { AND: [await this.open(), { id }] }, select: { id: true } });
    if (!ad) notFound('Annonce');
    await this.prisma.adReport.create({ data: { adId: id, ...input } });
    return { sent: true };
  }

  async photo(id: string): Promise<{ mime: string; data: Uint8Array }> {
    return (await this.prisma.adPhoto.findUnique({ where: { id }, select: { mime: true, data: true } })) ?? notFound('Photo');
  }

  async message(input: ContactInput): Promise<{ sent: true }> {
    await this.prisma.marketMessage.create({ data: { ...input, phone: this.settings.phone(input.phone) } });
    return { sent: true };
  }
}
