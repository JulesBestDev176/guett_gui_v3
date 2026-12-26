import { Injectable } from '@nestjs/common';
import { AD_STATES, type AdminAd, type AdminAdPayment, type AdminMarketOverview, type AdminMessage, type AdminReport, type AdStateCode, type BlockAdInput, type BlockedPhoneRow, type BlockPhoneInput, type MarketSession, type Page } from '@guettgui/contracts';
import { addMonths, type LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { AdMessagesService } from './ad-messages.service';
import { type AdMoment, AdSettingsService } from './ad-settings.service';
import { AD_INCLUDE, ADMIN_INCLUDE, AdView, online, stateOf, whereState } from './ad.view';
import { AdsService, changedBy, lockAd } from './ads.service';
import { pageNumber, searchWords } from './catalog.service';

const PAGE = 50;
const MONTHS = 6;

/** Administration du site d'annonces, réservée à la plateforme (R-PA-9). */
@Injectable()
export class MarketAdminService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly settings: AdSettingsService, private readonly view: AdView, private readonly ads: AdsService, private readonly messages: AdMessagesService) {}

  async session(): Promise<MarketSession> {
    const { id, fullName } = await this.identity.user(Context.userId());
    return { user: { id, fullName }, admin: Context.get().platformAdmin === true };
  }

  async overview(): Promise<AdminMarketOverview> {
    const { today, settings, country: { defaultTimezone } } = await this.settings.moment();
    const month = (k: number) => addMonths(`${today.slice(0, 7)}-01` as LocalDate, k).slice(0, 7);
    const [payments, live, reports, messages, sums] = await Promise.all([
      this.prisma.adPayment.count({ where: { status: 'PENDING' } }),
      this.prisma.classifiedAd.count({ where: online(today) }),
      this.prisma.adReport.count({ where: { handledAt: null } }),
      this.prisma.marketMessage.count({ where: { handledAt: null } }),
      this.prisma.$queryRaw<Array<{ month: string; amount: bigint; count: bigint }>>`
        SELECT to_char(decided_at AT TIME ZONE ${defaultTimezone}, 'YYYY-MM') AS month, sum(amount_minor) AS amount, count(*) AS count
        FROM ad_payments WHERE status = 'CONFIRMED' AND amount_minor > 0 AND to_char(decided_at AT TIME ZONE ${defaultTimezone}, 'YYYY-MM') >= ${month(1 - MONTHS)} GROUP BY 1`,
    ]);
    const byMonth = new Map(sums.map((s) => [s.month, s]));
    return {
      payments, online: live, reports, messages,
      months: Array.from({ length: MONTHS }, (_, i) => month(i + 1 - MONTHS)).map((m) => ({ month: m, amountMinor: Number(byMonth.get(m)?.amount ?? 0), count: Number(byMonth.get(m)?.count ?? 0) })),
      paymentReady: settings.monthlyMinor === 0 || !!settings.paymentPhone || !!settings.paymentInfo,
    };
  }

  /** Les plus anciens d'abord : premier payé, premier servi. */
  async payments(): Promise<AdminAdPayment[]> {
    const { today } = await this.settings.moment();
    const rows = await this.prisma.adPayment.findMany({ where: { status: 'PENDING' }, include: { ad: { include: ADMIN_INCLUDE } }, orderBy: { id: 'asc' }, take: 200 });
    const ads = await this.view.admin(rows.map((p) => p.ad), today);
    return rows.map((p, i) => ({ id: p.id, months: p.months, amountMinor: p.amountMinor, createdAt: p.createdAt.toISOString(), extension: !!p.ad.publishedAt, ad: ads[i]! }));
  }

  async confirm(paymentId: string, phoneChecked: boolean): Promise<AdminAdPayment[]> {
    await this.onPending(paymentId, async (db, ad, payment, at) => {
      if (!ad.phoneVerifiedAt) {
        if (!phoneChecked) conflict('INVALID_STATE', 'Ce numéro n’a pas été prouvé par un code : appelez la personne avant de publier');
        await db.classifiedAd.update({ where: { id: ad.id }, data: { phoneVerifiedAt: at.now } });
      }
      await this.ads.publish(db, at, ad, payment, Context.userId());
    });
    return this.payments();
  }

  async refuse(paymentId: string, reason: string): Promise<AdminAdPayment[]> {
    await this.onPending(paymentId, async (db, ad, payment, at) => {
      const { now } = at;
      await db.adPayment.update({ where: { id: payment.id }, data: { status: 'REFUSED', reason, decidedAt: now, decidedBy: Context.userId() } });
      await db.classifiedAd.update({ where: { id: ad.id }, data: changedBy(Context.userId(), now) });
      await db.adEvent.create({ data: { adId: ad.id, action: 'REFUSED', detail: reason, at: now, byUserId: Context.userId() } });
      await this.messages.refused(db, at, ad, payment.id, reason);
    });
    return this.payments();
  }

  /** Un paiement se décide une seule fois, même avec deux administrateurs (R-PA-3). */
  private async onPending(paymentId: string, act: (db: Parameters<typeof lockAd>[0], ad: Awaited<ReturnType<typeof lockAd>>, payment: { id: string; months: number }, at: AdMoment) => Promise<void>): Promise<void> {
    const at = await this.settings.moment();
    await this.prisma.tx(async (db) => {
      const found = (await db.adPayment.findUnique({ where: { id: paymentId }, select: { adId: true } })) ?? notFound('Paiement');
      const ad = await lockAd(db, found.adId);
      const payment = await db.adPayment.findUniqueOrThrow({ where: { id: paymentId } });
      if (payment.status !== 'PENDING') conflict('INVALID_STATE', 'Ce paiement a déjà été traité ou remplacé');
      await act(db, ad, payment, at);
    });
  }

  async list(q?: string, state?: string, page?: string): Promise<Page<AdminAd>> {
    const { today } = await this.settings.moment();
    if (state && !AD_STATES.includes(state as AdStateCode)) unprocessable('VALIDATION_FAILED', 'Filtre invalide');
    const digits = typeof q === 'string' ? q.replace(/\D/g, '') : '';
    const text: Prisma.ClassifiedAdWhereInput[] = searchWords(q).map((w) => ({ search: { contains: w } }));
    const where: Prisma.ClassifiedAdWhereInput = {
      AND: [
        state ? whereState(state as AdStateCode, today) : {},
        // Un nombre peut être une référence d'annonce ou un bout de numéro.
        { OR: [{ AND: text }, ...(digits.length >= 4 && digits.length <= 9 ? [{ number: Number(digits) }] : []), ...(digits.length >= 6 ? [{ phone: { contains: digits } }] : [])] },
      ],
    };
    const n = pageNumber(page);
    const [rows, total] = await Promise.all([this.prisma.classifiedAd.findMany({ where, include: ADMIN_INCLUDE, orderBy: { id: 'desc' }, skip: (n - 1) * PAGE, take: PAGE }), this.prisma.classifiedAd.count({ where })]);
    return { items: await this.view.admin(rows, today), total, page: n, pageSize: PAGE };
  }

  async block(id: string, input: BlockAdInput): Promise<AdminAd> {
    const { now, today } = await this.settings.moment();
    const userId = Context.userId();
    await this.prisma.tx(async (db) => {
      const ad = await lockAd(db, id);
      if ((ad.decision === 'BLOCKED') === input.blocked) conflict('INVALID_STATE', 'Cette annonce a déjà changé d’état');
      if (input.blocked) await this.ads.dropPending(db, id, now);
      await db.classifiedAd.update({ where: { id }, data: { decision: input.blocked ? 'BLOCKED' : 'OPEN', decisionReason: input.blocked ? input.reason : null, ...changedBy(userId, now) } });
      await db.adEvent.create({ data: { adId: id, action: input.blocked ? 'BLOCKED' : 'UNBLOCKED', detail: input.blocked ? input.reason : null, at: now, byUserId: userId } });
    });
    const row = await this.prisma.classifiedAd.findUniqueOrThrow({ where: { id }, include: ADMIN_INCLUDE });
    return (await this.view.admin([row], today))[0]!;
  }

  async blockedPhones(): Promise<BlockedPhoneRow[]> {
    const rows = await this.prisma.blockedPhone.findMany({ where: { liftedAt: null }, orderBy: { blockedAt: 'desc' }, take: 500 });
    const names = await this.identity.userNames(rows.map((r) => r.blockedBy).filter((x): x is string => !!x));
    return rows.map((r) => ({ phone: r.phone, reason: r.reason, blockedAt: r.blockedAt.toISOString(), by: names.get(r.blockedBy ?? '') ?? 'Compte inconnu' }));
  }

  /** Le numéro ne publie plus, et ses annonces quittent le site (R-PA-9). */
  async blockPhone(input: BlockPhoneInput): Promise<BlockedPhoneRow[]> {
    const phone = this.settings.phone(input.phone);
    const { now } = await this.settings.moment();
    const userId = Context.userId();
    await this.prisma.tx(async (db) => {
      const data = { reason: input.reason, blockedAt: now, blockedBy: userId, liftedAt: null, liftedBy: null };
      await db.blockedPhone.upsert({ where: { phone }, create: { phone, ...data }, update: data });
      const ads = await db.classifiedAd.findMany({ where: { phone, decision: { not: 'BLOCKED' } }, select: { id: true }, orderBy: { id: 'asc' } });
      for (const { id } of ads) {
        await lockAd(db, id);
        await this.ads.dropPending(db, id, now);
        await db.classifiedAd.update({ where: { id }, data: { decision: 'BLOCKED', decisionReason: input.reason, ...changedBy(userId, now) } });
        await db.adEvent.create({ data: { adId: id, action: 'BLOCKED', detail: input.reason, at: now, byUserId: userId } });
      }
    });
    return this.blockedPhones();
  }

  /** Les annonces retirées ne reviennent pas d'elles-mêmes : l'administration remet celles qu'elle veut. */
  async unblockPhone(raw: string): Promise<BlockedPhoneRow[]> {
    const { now } = await this.settings.moment();
    const done = await this.prisma.blockedPhone.updateMany({ where: { phone: this.settings.phone(raw), liftedAt: null }, data: { liftedAt: now, liftedBy: Context.userId() } });
    if (!done.count) notFound('Numéro bloqué');
    return this.blockedPhones();
  }

  async reports(): Promise<AdminReport[]> {
    const { today } = await this.settings.moment();
    const rows = await this.prisma.adReport.findMany({ include: { ad: { include: AD_INCLUDE } }, orderBy: [{ handledAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }], take: 200 });
    return rows.map((r) => ({ id: r.id, reason: r.reason, body: r.body, createdAt: r.createdAt.toISOString(), handled: !!r.handledAt, ad: { id: r.adId, number: r.ad.number, title: r.ad.title, phone: r.ad.phone, state: stateOf(r.ad, today) } }));
  }

  async handleReport(id: string): Promise<AdminReport[]> {
    const { now } = await this.settings.moment();
    const done = await this.prisma.adReport.updateMany({ where: { id, handledAt: null }, data: { handledAt: now, handledBy: Context.userId() } });
    if (!done.count) notFound('Signalement');
    return this.reports();
  }

  async inbox(): Promise<AdminMessage[]> {
    const rows = await this.prisma.marketMessage.findMany({ orderBy: [{ handledAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }], take: 200 });
    return rows.map((m) => ({ id: m.id, name: m.name, phone: m.phone, subject: m.subject, body: m.body, createdAt: m.createdAt.toISOString(), handled: !!m.handledAt }));
  }

  async handleMessage(id: string): Promise<AdminMessage[]> {
    const { now } = await this.settings.moment();
    const done = await this.prisma.marketMessage.updateMany({ where: { id, handledAt: null }, data: { handledAt: now, handledBy: Context.userId() } });
    if (!done.count) notFound('Message');
    return this.inbox();
  }
}
