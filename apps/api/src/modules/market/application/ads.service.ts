import { Injectable } from '@nestjs/common';
import type { AdDecisionInput, AdInput, ExtendAdInput, MyAdResult, MyAdsPage, PhotoInput, UpdateAdInput } from '@guettgui/contracts';
import { MARKET_NAME, addMonths, adPeriod, searchable } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { conflict, DomainError, notFound, unprocessable } from '../../../core/errors';
import { checkVersion } from '../../../core/meta.service';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { AdAccessService, type Advertiser } from './ad-access.service';
import { AdMessagesService } from './ad-messages.service';
import { AdPhotosService } from './ad-photos.service';
import { type AdMoment, AdSettingsService } from './ad-settings.service';
import { AD_INCLUDE, type AdRow, AdView, online, sellerName, stateOf } from './ad.view';

/** Au-delà, un numéro ne fait que remplir la liste des paiements à valider. */
const MAX_WAITING = 10;
const MAX_FREE = 20;
const MAX_LOOSE_PHOTOS = 60;

/** Signature des formats acceptés : l'extension annoncée ne suffit pas (SEC-9). */
function matchesFormat(mime: PhotoInput['mime'], b: Buffer): boolean {
  switch (mime) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/webp':
      return b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP';
  }
}

/** Les actions sur une même annonce passent l'une après l'autre : paiement confirmé et durée changée ne se croisent pas. */
export async function lockAd(db: Db, id: string): Promise<AdRow> {
  await db.$queryRaw`SELECT 1 FROM classified_ads WHERE id = ${id}::uuid FOR UPDATE`;
  return (await db.classifiedAd.findUnique({ where: { id }, include: AD_INCLUDE })) ?? notFound('Annonce');
}

/** Un auteur vide désigne l'annonceur. */
export const changedBy = (userId: string | null, now: Date) => ({ updatedBy: userId, updatedAt: now, version: { increment: 1 } });

/** Publier et gérer ses annonces, sans compte (ADR 0016). */
@Injectable()
export class AdsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AdAccessService, private readonly settings: AdSettingsService, private readonly view: AdView, private readonly messages: AdMessagesService, private readonly photos: AdPhotosService) {}

  async mine({ phone }: Advertiser): Promise<MyAdsPage> {
    const [{ today, settings }, rows] = await Promise.all([this.settings.moment(), this.prisma.classifiedAd.findMany({ where: { phone }, include: AD_INCLUDE, orderBy: { id: 'desc' }, take: 200 })]);
    return { phone, guide: this.settings.guide(settings), ads: rows.map((a) => this.view.mine(a, today)) };
  }

  async addPhoto({ phone }: Advertiser, input: PhotoInput): Promise<{ id: string }> {
    await this.access.assertAllowed(phone);
    const data = Buffer.from(input.data, 'base64');
    if (!matchesFormat(input.mime, data)) unprocessable('VALIDATION_FAILED', 'Cette image ne s’ouvre pas : essayez en JPEG ou PNG');
    const { now } = await this.settings.moment();
    const loose = await this.prisma.adPhoto.count({ where: { phone, adId: null, createdAt: { gt: new Date(now.getTime() - 86_400_000) } } });
    if (loose >= MAX_LOOSE_PHOTOS) throw new DomainError(429, 'RATE_LIMITED', 'Trop de photos envoyées aujourd’hui : réessayez demain');
    return this.photos.add({ phone, mime: input.mime, data, createdAt: now });
  }

  async create(who: Advertiser, input: AdInput, requestKey: string): Promise<MyAdResult> {
    const { phone, verified } = who;
    await this.access.assertAllowed(phone);
    const at = await this.settings.moment();
    const { now } = at;
    const amountMinor = this.settings.quote(at.settings, input.months, input.expectedAmountMinor);
    const id = await this.prisma.tx(async (db) => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`ad:${phone}`}, 0))`;
      const same = await db.classifiedAd.findUnique({ where: { phone_requestKey: { phone, requestKey } }, select: { id: true } });
      if (same) return same.id;
      const waiting = await db.classifiedAd.count({ where: { phone, decision: 'OPEN', endsOn: null, payments: { some: { status: 'PENDING' } } } });
      if (waiting >= MAX_WAITING) conflict('INVALID_STATE', `Vous avez déjà ${MAX_WAITING} annonces en attente de paiement : réglez-les ou retirez-les d’abord`);
      if (amountMinor === 0 && (await db.classifiedAd.count({ where: { phone, ...online(at.today) } })) >= MAX_FREE) conflict('INVALID_STATE', `Vous avez déjà ${MAX_FREE} annonces gratuites en ligne : retirez-en une d’abord`);
      const category = await this.category(db, input.categoryCode);
      const { firstName, lastName, title, about, categoryCode, priceMinor, region, city } = input;
      const ad = await db.classifiedAd.create({ data: { phone, requestKey, phoneVerifiedAt: verified ? now : null, firstName, lastName, title, about, categoryCode, priceMinor, region, city, search: searchable(title, category.label, category.labelAr, city, region, sellerName(input)), language: Context.get().language, createdAt: now, updatedAt: now } });
      await this.attach(db, at, ad.id, phone, input.photos);
      await db.adEvent.create({ data: { adId: ad.id, action: 'CREATED', at: now } });
      await this.request(db, at, await lockAd(db, ad.id), input.months, amountMinor, requestKey);
      return ad.id;
    });
    return this.result(id);
  }

  async update({ phone }: Advertiser, id: string, input: UpdateAdInput): Promise<MyAdResult> {
    const at = await this.settings.moment();
    const { now } = at;
    await this.prisma.tx(async (db) => {
      const ad = await this.own(db, id, phone);
      checkVersion(ad);
      const { photos, ...fields } = input;
      const next = { firstName: ad.firstName, lastName: ad.lastName, title: ad.title, categoryCode: ad.categoryCode, city: ad.city, region: ad.region, ...fields };
      const category = next.categoryCode === ad.categoryCode ? ad.category : await this.category(db, next.categoryCode);
      if (photos) await this.attach(db, at, id, phone, photos);
      await db.classifiedAd.update({ where: { id }, data: { ...fields, search: searchable(next.title, category.label, category.labelAr, next.city, next.region, sellerName(next)), ...changedBy(null, now) } });
      await db.adEvent.create({ data: { adId: id, action: 'EDITED', at: now } });
    });
    return this.result(id);
  }

  /** Vendue, retirée, ou remise en ligne après une erreur ; le temps payé continue de courir (R-PA-7). */
  async decide({ phone }: Advertiser, id: string, { decision }: AdDecisionInput): Promise<MyAdResult> {
    const { now } = await this.settings.moment();
    await this.prisma.tx(async (db) => {
      const ad = await this.own(db, id, phone);
      if (ad.decision === decision) return;
      if (decision !== 'OPEN') await this.dropPending(db, id, now);
      await db.classifiedAd.update({ where: { id }, data: { decision, soldAt: decision === 'SOLD' ? now : null, ...changedBy(null, now) } });
      await db.adEvent.create({ data: { adId: id, action: { OPEN: 'REOPENED', SOLD: 'SOLD', WITHDRAWN: 'WITHDRAWN' }[decision], at: now } });
    });
    return this.result(id);
  }

  /** Demande une durée de plus ; une demande encore en attente est remplacée. */
  async extend({ phone }: Advertiser, id: string, input: ExtendAdInput, requestKey: string): Promise<MyAdResult> {
    await this.access.assertAllowed(phone);
    const at = await this.settings.moment();
    const amountMinor = this.settings.quote(at.settings, input.months, input.expectedAmountMinor);
    await this.prisma.tx(async (db) => {
      const ad = await this.own(db, id, phone);
      if (await db.adPayment.findUnique({ where: { adId_requestKey: { adId: id, requestKey } }, select: { id: true } })) return;
      if (ad.decision !== 'OPEN') conflict('INVALID_STATE', 'Remettez d’abord l’annonce en ligne');
      // Gratuite, elle n'a jamais plus d'une durée d'avance (R-PA-12).
      const endsOn = toLocal(ad.endsOn);
      if (amountMinor === 0 && endsOn && endsOn > addMonths(at.today, input.months)) conflict('INVALID_STATE', 'Votre annonce est déjà prolongée : revenez plus tard');
      await this.request(db, at, ad, input.months, amountMinor, requestKey);
    });
    return this.result(id);
  }

  /** Enregistre le paiement attendu ; gratuit et numéro prouvé, l'annonce part tout de suite (R-PA-3). */
  private async request(db: Db, at: AdMoment, ad: AdRow, months: number, amountMinor: number, requestKey: string): Promise<void> {
    const { now, country } = at;
    await this.dropPending(db, ad.id, now);
    const payment = await db.adPayment.create({ data: { adId: ad.id, months, amountMinor, currencyCode: country.defaultCurrency, requestKey, createdAt: now } });
    await db.adEvent.create({ data: { adId: ad.id, action: 'REQUESTED', detail: String(months), at: now } });
    if (amountMinor === 0 && ad.phoneVerifiedAt) await this.publish(db, at, ad, payment, null);
  }

  /** Met en ligne ou prolonge. L'appelant tient le verrou de l'annonce. */
  async publish(db: Db, at: AdMoment, ad: AdRow, payment: { id: string; months: number }, userId: string | null): Promise<void> {
    const { now, today } = at;
    const extended = stateOf(ad, today) === 'ONLINE';
    const { startsOn, endsOn } = adPeriod(toLocal(ad.endsOn), today, payment.months);
    await db.adPayment.update({ where: { id: payment.id }, data: { status: 'CONFIRMED', startsOn: fromLocal(startsOn), endsOn: fromLocal(endsOn), decidedAt: now, decidedBy: userId } });
    await db.classifiedAd.update({ where: { id: ad.id }, data: { endsOn: fromLocal(endsOn), publishedAt: extended ? ad.publishedAt : now, ...changedBy(userId, now) } });
    await db.adEvent.create({ data: { adId: ad.id, action: 'PUBLISHED', detail: endsOn, at: now, byUserId: userId } });
    await this.messages.published(db, at, ad, payment.id, endsOn, extended);
  }

  async dropPending(db: Db, adId: string, now: Date): Promise<void> {
    await db.adPayment.updateMany({ where: { adId, status: 'PENDING' }, data: { status: 'CANCELLED', decidedAt: now } });
  }

  private async own(db: Db, id: string, phone: string): Promise<AdRow> {
    const ad = await lockAd(db, id);
    if (ad.phone !== phone) notFound('Annonce');
    if (ad.decision === 'BLOCKED') conflict('INVALID_STATE', `Cette annonce a été retirée par ${MARKET_NAME} : écrivez-nous`);
    return ad;
  }

  private async result(id: string): Promise<MyAdResult> {
    const [{ today, settings }, ad] = await Promise.all([this.settings.moment(), this.prisma.classifiedAd.findUniqueOrThrow({ where: { id }, include: AD_INCLUDE })]);
    return { ad: this.view.mine(ad, today), guide: this.settings.guide(settings) };
  }

  private async category(db: Db, code: string) {
    return (await db.marketCategory.findFirst({ where: { code, active: true } })) ?? unprocessable('VALIDATION_FAILED', 'Choisissez une catégorie');
  }

  /** Photos dans l'ordre choisi. Celles d'un autre numéro ou d'une autre annonce sont refusées. */
  private async attach(db: Db, { settings: { photosMax } }: AdMoment, adId: string, phone: string, photos: string[]): Promise<void> {
    if (photos.length > photosMax) unprocessable('VALIDATION_FAILED', `${photosMax} photos au maximum`);
    await db.adPhoto.updateMany({ where: { adId, id: { notIn: photos } }, data: { adId: null } });
    for (const [sort, id] of photos.entries()) {
      const done = await db.adPhoto.updateMany({ where: { id, phone, OR: [{ adId: null }, { adId }] }, data: { adId, sort } });
      if (!done.count) unprocessable('VALIDATION_FAILED', 'Une photo est introuvable : ajoutez-la de nouveau');
    }
  }
}
