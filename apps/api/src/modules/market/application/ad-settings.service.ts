import { Injectable } from '@nestjs/common';
import type { ActorRef, AdDuration, AdminCategory, AdOffer, AdPaymentGuide, AdSettingsInput, AdSettingsView, CategoryInput, CategoryOrderInput, MarketArt, MarketColor } from '@guettgui/contracts';
import { adPrice, categoryCode, localDateOf, localTimeOf, type LocalDate } from '@guettgui/domain';
import { loadConfig } from '../../../config';
import { touched } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { checkVersion } from '../../../core/meta.service';
import { PrismaService } from '../../../core/prisma.service';
import type { AdSettings, CountryProfile, Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { actorWords, online } from './ad.view';

/** L'instant, le jour du pays du site et les réglages : lus une fois avant une transaction, qui ne demande ainsi jamais une deuxième connexion. */
export interface AdMoment {
  now: Date;
  today: LocalDate;
  /** `HH:mm` */
  time: string;
  country: CountryProfile;
  settings: AdSettings;
}

export const durationsOf = (s: AdSettings) => (s.durations as unknown as AdDuration[]).slice().sort((a, b) => a.months - b.months);

/** Prix, durées, consignes de paiement et catégories du site d'annonces (R-PA-2). */
@Injectable()
export class AdSettingsService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly clock: Clock) {}

  private country(): Promise<CountryProfile> {
    return this.identity.country(loadConfig().MARKET_COUNTRY);
  }

  private row(): Promise<AdSettings> {
    return this.prisma.adSettings.findUniqueOrThrow({ where: { id: 1 } });
  }

  async moment(): Promise<AdMoment> {
    const [country, settings] = await Promise.all([this.country(), this.row()]);
    const now = this.clock.now();
    return { now, today: localDateOf(now, country.defaultTimezone), time: localTimeOf(now, country.defaultTimezone), country, settings };
  }

  phone(raw: string): string {
    return this.identity.phoneIn(loadConfig().MARKET_COUNTRY, raw) ?? unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
  }

  /** Sans paiement, une seule durée, la plus courte : elle se prolonge gratuitement (R-PA-12). */
  offers(s: AdSettings): AdOffer[] {
    if (!s.paid) return durationsOf(s).slice(0, 1).map((d) => ({ months: d.months, discountPercent: 0, amountMinor: 0 }));
    return durationsOf(s).map((d) => ({ ...d, amountMinor: adPrice(s.monthlyMinor, d.months, d.discountPercent) }));
  }

  /** Montant à payer pour une durée proposée ; refusé s'il n'est plus celui que la personne a vu. */
  quote(s: AdSettings, months: number, expectedAmountMinor: number): number {
    const offer = this.offers(s).find((o) => o.months === months);
    if (!offer) unprocessable('VALIDATION_FAILED', 'Cette durée n’est plus proposée');
    if (offer.amountMinor !== expectedAmountMinor) conflict('INVALID_STATE', 'Le prix a changé : vérifiez le montant avant d’envoyer');
    return offer.amountMinor;
  }

  guide(s: AdSettings): AdPaymentGuide {
    return { phone: s.paymentPhone, link: s.paymentLink, info: s.paymentInfo, contactPhone: s.contactPhone };
  }

  async view(): Promise<AdSettingsView> {
    const s = await this.row();
    const names = await this.identity.userNames([s.createdBy, s.updatedBy].filter((x): x is string => !!x));
    const actor = (id: string | null): ActorRef => (id ? { id, name: names.get(id) ?? actorWords().unknown } : { id: 'system', name: actorWords().system });
    return {
      paid: s.paid, monthlyMinor: s.monthlyMinor, durations: durationsOf(s), paymentPhone: s.paymentPhone, paymentInfo: s.paymentInfo, paymentLink: s.paymentLink, contactPhone: s.contactPhone,
      photosMax: s.photosMax, reminderDays: s.reminderDays, soldDays: s.soldDays, siteUrl: s.siteUrl,
      meta: { createdAt: s.createdAt.toISOString(), createdBy: actor(s.createdBy), updatedAt: s.updatedAt.toISOString(), updatedBy: actor(s.updatedBy), version: s.version },
    };
  }

  async save(input: AdSettingsInput): Promise<AdSettingsView> {
    const s = await this.row();
    checkVersion(s);
    const phone = (raw: string) => (raw ? this.phone(raw) : null);
    const done = await this.prisma.adSettings.updateMany({
      where: { id: 1, version: s.version },
      data: { ...input, durations: input.durations as never, paymentPhone: phone(input.paymentPhone), contactPhone: phone(input.contactPhone), ...touched() },
    });
    if (!done.count) conflict('INVALID_STATE', 'Quelqu’un vient de changer ces réglages : rechargez la page');
    return this.view();
  }

  async categories(): Promise<AdminCategory[]> {
    const { today } = await this.moment();
    const count = (where: Prisma.ClassifiedAdWhereInput) => this.prisma.classifiedAd.groupBy({ by: ['categoryCode'], where, _count: true });
    const [rows, all, live] = await Promise.all([this.prisma.marketCategory.findMany({ orderBy: [{ sort: 'asc' }, { code: 'asc' }] }), count({}), count(online(today))]);
    const of = (list: typeof all, code: string) => list.find((x) => x.categoryCode === code)?._count ?? 0;
    return rows.map((c) => ({ code: c.code, label: c.label, labelAr: c.labelAr, color: c.color as MarketColor, art: c.art as MarketArt, active: c.active, online: of(live, c.code), total: of(all, c.code) }));
  }

  /** Range toutes les catégories ; une liste incomplète est refusée, une autre personne vient d'en ajouter une. */
  async orderCategories({ codes }: CategoryOrderInput): Promise<AdminCategory[]> {
    await this.prisma.tx(async (db) => {
      const known = await db.marketCategory.findMany({ select: { code: true } });
      const asked = new Set(codes);
      if (known.length !== codes.length || known.some((c) => !asked.has(c.code))) conflict('INVALID_STATE', 'Les catégories ont changé : rechargez la page');
      for (const [sort, code] of codes.entries()) await db.marketCategory.update({ where: { code }, data: { sort } });
    });
    return this.categories();
  }

  /** Ajoute une catégorie, ou change celle dont on donne le code. Elle se masque, elle ne se supprime pas. */
  async saveCategory({ code, ...data }: CategoryInput): Promise<AdminCategory[]> {
    if (code) {
      const done = await this.prisma.marketCategory.updateMany({ where: { code }, data });
      if (!done.count) notFound('Catégorie');
      return this.categories();
    }
    const created = categoryCode(data.label) || unprocessable('VALIDATION_FAILED', 'Donnez un nom à la catégorie');
    const last = await this.prisma.marketCategory.aggregate({ _max: { sort: true } });
    const { count } = await this.prisma.marketCategory.createMany({ data: { ...data, code: created, sort: (last._max.sort ?? 0) + 1 }, skipDuplicates: true });
    if (!count) conflict('INVALID_STATE', 'Cette catégorie existe déjà');
    return this.categories();
  }
}
