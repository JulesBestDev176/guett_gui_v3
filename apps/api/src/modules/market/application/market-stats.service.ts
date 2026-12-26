import { Injectable } from '@nestjs/common';
import { AD_METRICS, AD_STATES, type AdMetric, type AdminMarketOverview, type AdminSeller, type AdPaymentDecision, type AdPaymentHistory, type Page } from '@guettgui/contracts';
import { addDays, STATS_PERIODS, statsWindow, type LocalDate, type StatsPeriod } from '@guettgui/domain';
import { fromLocal } from '../../../core/dates';
import { unprocessable } from '../../../core/errors';
import { PrismaService } from '../../../core/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import { AdSettingsService } from './ad-settings.service';
import { actorWords, online, whereState } from './ad.view';
import { pageNumber, searchWords } from './catalog.service';

const PAGE = 50;
const SOON_DAYS = 7;
const SHORT = 6;
const DECISIONS: AdPaymentDecision[] = ['CONFIRMED', 'REFUSED', 'CANCELLED'];
const SELLER_SORTS = { recent: Prisma.sql`last_at DESC`, ads: Prisma.sql`ads DESC`, paid: Prisma.sql`paid DESC` };

const zero = (): Record<AdMetric, number> => ({ cashed: 0, ads: 0, sellers: 0, views: 0, contacts: 0 });
/** Un filtre d'adresse répété arrive en tableau : seule une valeur connue passe. */
function pick<T extends string>(value: unknown, known: readonly T[], fallback: T): T {
  if (value === undefined || value === '') return fallback;
  return known.find((k) => k === value) ?? unprocessable('VALIDATION_FAILED', 'Filtre invalide');
}

/** Chiffres du site d'annonces pour la plateforme (R-PA-11). */
@Injectable()
export class MarketStatsService {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade, private readonly settings: AdSettingsService) {}

  async overview(asked?: string): Promise<AdminMarketOverview> {
    const period = pick<StatsPeriod>(asked, STATS_PERIODS, 'month');
    const { now, today, settings, country } = await this.settings.moment();
    const free = !settings.paid || settings.monthlyMinor === 0;
    const window = statsWindow(today, period);
    const live = online(today);
    const { adPayment, classifiedAd, adReport, marketMessage, adMessage, adEvent, marketCategory } = this.prisma;
    const [pending, onlineCount, endingSoon, reports, messages, failedMessages, rows, categories, byCategory, byRegion, states, top, events] = await Promise.all([
      adPayment.aggregate({ where: { status: 'PENDING' }, _count: true, _sum: { amountMinor: true } }),
      classifiedAd.count({ where: live }),
      classifiedAd.count({ where: { AND: [live, { endsOn: { lt: fromLocal(addDays(today, SOON_DAYS)) } }] } }),
      adReport.count({ where: { handledAt: null } }),
      marketMessage.count({ where: { handledAt: null } }),
      adMessage.count({ where: { status: 'FAILED', createdAt: { gt: new Date(now.getTime() - SOON_DAYS * 86_400_000) } } }),
      this.daily(window.before.from, today, country.defaultTimezone),
      marketCategory.findMany({ orderBy: [{ sort: 'asc' }, { code: 'asc' }] }),
      classifiedAd.groupBy({ by: ['categoryCode'], where: live, _count: true }),
      classifiedAd.groupBy({ by: ['region'], where: live, _count: true, orderBy: [{ _count: { region: 'desc' } }, { region: 'asc' }], take: SHORT }),
      Promise.all(AD_STATES.map(async (state) => ({ state, count: await classifiedAd.count({ where: whereState(state, today) }) }))),
      classifiedAd.findMany({ where: { AND: [live, { views: { gt: 0 } }] }, select: { id: true, number: true, title: true, views: true, contacts: true }, orderBy: [{ views: 'desc' }, { id: 'desc' }], take: SHORT }),
      adEvent.findMany({ include: { ad: { select: { number: true, title: true } } }, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 8 }),
    ]);

    const totals = Object.fromEntries(AD_METRICS.map((m) => [m, { now: 0, before: 0 }])) as AdminMarketOverview['totals'];
    const points = new Map(window.points.map((at) => [at, zero()]));
    const perCategory = new Map(categories.map((c) => [c.code, zero()]));
    for (const { day, code, metric, value } of rows) {
      const n = Number(value);
      if (day >= window.from) {
        totals[metric].now += n;
        points.get(period === 'year' ? day.slice(0, 7) : day)![metric] += n;
        perCategory.get(code)![metric] += n;
      } else if (day <= window.before.to) totals[metric].before += n;
    }
    // « Terminée » reprend les refusées dans la liste : ici chaque annonce ne compte qu'une fois.
    const refused = states.find((s) => s.state === 'REFUSED')?.count ?? 0;
    const names = await this.identity.userNames(events.map((e) => e.byUserId).filter((x): x is string => !!x));
    return {
      period, payments: pending._count, pendingMinor: pending._sum.amountMinor ?? 0, online: onlineCount, endingSoon, reports, messages, failedMessages, totals,
      points: [...points].map(([at, p]) => ({ at, ...p })),
      categories: categories.map((c) => {
        const { cashed, ads, views, contacts } = perCategory.get(c.code)!;
        return { code: c.code, label: c.label, labelAr: c.labelAr, online: byCategory.find((x) => x.categoryCode === c.code)?._count ?? 0, cashed, ads, views, contacts };
      }),
      regions: byRegion.map((r) => ({ region: r.region, online: r._count })),
      states: states.map((s) => (s.state === 'ENDED' ? { ...s, count: s.count - refused } : s)).filter((s) => s.count > 0),
      top,
      activity: events.map((e) => ({ action: e.action, at: e.at.toISOString(), by: e.byUserId ? (names.get(e.byUserId) ?? actorWords().unknown) : actorWords().seller, detail: e.detail, number: e.ad.number, title: e.ad.title })),
      free,
      paymentReady: free || !!settings.paymentPhone || !!settings.paymentInfo || !!settings.paymentLink,
    };
  }

  /** Chaque chiffre par jour du pays du site et par catégorie. */
  private daily(from: LocalDate, to: LocalDate, tz: string) {
    const day = (column: Prisma.Sql) => Prisma.sql`to_char(${column} AT TIME ZONE ${tz}, 'YYYY-MM-DD')`;
    return this.prisma.$queryRaw<Array<{ day: LocalDate; code: string; metric: AdMetric; value: bigint }>>`
      SELECT day, code, metric, sum(value)::bigint AS value FROM (
        SELECT ${day(Prisma.sql`p.decided_at`)} AS day, a.category_code AS code, 'cashed' AS metric, p.amount_minor::bigint AS value
          FROM ad_payments p JOIN classified_ads a ON a.id = p.ad_id WHERE p.status = 'CONFIRMED'
        UNION ALL SELECT ${day(Prisma.sql`created_at`)}, category_code, 'ads', 1 FROM classified_ads
        UNION ALL SELECT ${day(Prisma.sql`created_at`)}, category_code, 'sellers', 1
          FROM (SELECT DISTINCT ON (phone) created_at, category_code FROM classified_ads ORDER BY phone, id) first_ads
        UNION ALL SELECT to_char(day, 'YYYY-MM-DD'), category_code, 'views', views FROM market_days
        UNION ALL SELECT to_char(day, 'YYYY-MM-DD'), category_code, 'contacts', contacts FROM market_days
      ) facts WHERE day BETWEEN ${from} AND ${to} GROUP BY 1, 2, 3`;
  }

  /** Un vendeur est un numéro : ses annonces, ce qu'il a payé, ce qu'il a reçu. */
  async sellers(q?: string, sort?: string, page?: string): Promise<Page<AdminSeller>> {
    const { today } = await this.settings.moment();
    const order = SELLER_SORTS[pick(sort, ['recent', 'ads', 'paid'] as const, 'recent')];
    const n = pageNumber(page);
    const digits = typeof q === 'string' ? q.replace(/\D/g, '') : '';
    const words = searchWords(q);
    // Un nombre cherche un numéro ; sinon un lieu ou un titre d'annonce.
    const where = digits.length >= 4 ? Prisma.sql`WHERE phone LIKE ${`%${digits}%`}` : words.length ? Prisma.sql`WHERE ${Prisma.join(words.map((w) => Prisma.sql`strpos(search, ${w}) > 0`), ' AND ')}` : Prisma.empty;
    const [rows, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<Array<{ phone: string; name: string; city: string; region: string; ads: bigint; online: bigint; paid: bigint; views: bigint; contacts: bigint; first_at: Date; last_at: Date; blocked: boolean }>>`
        SELECT a.phone, (array_agg(trim(a.first_name || ' ' || a.last_name) ORDER BY a.id DESC))[1] AS name, (array_agg(a.city ORDER BY a.id DESC))[1] AS city, (array_agg(a.region ORDER BY a.id DESC))[1] AS region, count(*) AS ads,
          count(*) FILTER (WHERE a.decision = 'OPEN' AND a.ends_on >= ${today}::date) AS online,
          COALESCE(sum((SELECT sum(p.amount_minor) FROM ad_payments p WHERE p.ad_id = a.id AND p.status = 'CONFIRMED')), 0)::bigint AS paid,
          sum(a.views) AS views, sum(a.contacts) AS contacts, min(a.created_at) AS first_at, max(a.created_at) AS last_at,
          EXISTS (SELECT 1 FROM blocked_phones b WHERE b.phone = a.phone AND b.lifted_at IS NULL) AS blocked
        FROM classified_ads a WHERE a.phone IN (SELECT phone FROM classified_ads ${where}) GROUP BY a.phone ORDER BY ${order}, a.phone LIMIT ${PAGE} OFFSET ${(n - 1) * PAGE}`,
      this.prisma.$queryRaw<[{ total: bigint }]>`SELECT count(DISTINCT phone) AS total FROM classified_ads ${where}`,
    ]);
    return {
      items: rows.map((r) => ({
        phone: r.phone, name: r.name, city: r.city, region: r.region, ads: Number(r.ads), online: Number(r.online), paidMinor: Number(r.paid), views: Number(r.views), contacts: Number(r.contacts),
        firstAt: r.first_at.toISOString(), lastAt: r.last_at.toISOString(), blocked: r.blocked,
      })),
      total: Number(total), page: n, pageSize: PAGE,
    };
  }

  /** Paiements déjà décidés, le plus récent d'abord. */
  async history(q?: string, asked?: string, page?: string): Promise<AdPaymentHistory> {
    const status = pick<AdPaymentDecision | 'ALL'>(asked, [...DECISIONS, 'ALL'], 'ALL');
    const digits = typeof q === 'string' ? q.replace(/\D/g, '') : '';
    const words = searchWords(q);
    const ad: Prisma.ClassifiedAdWhereInput = {
      OR: [{ AND: words.map((w) => ({ search: { contains: w } })) }, ...(digits.length >= 4 && digits.length <= 9 ? [{ number: Number(digits) }] : []), ...(digits.length >= 6 ? [{ phone: { contains: digits } }] : [])],
    };
    const where: Prisma.AdPaymentWhereInput = { status: status === 'ALL' ? { in: DECISIONS } : status, ...(words.length ? { ad } : {}) };
    const n = pageNumber(page);
    const [rows, total, cashed] = await Promise.all([
      this.prisma.adPayment.findMany({ where, include: { ad: { select: { number: true, title: true, phone: true } } }, orderBy: [{ decidedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }], skip: (n - 1) * PAGE, take: PAGE }),
      this.prisma.adPayment.count({ where }),
      this.prisma.adPayment.aggregate({ where: { AND: [where, { status: 'CONFIRMED' }] }, _sum: { amountMinor: true } }),
    ]);
    const names = await this.identity.userNames(rows.map((r) => r.decidedBy).filter((x): x is string => !!x));
    return {
      items: rows.map((r) => ({
        id: r.id, adNumber: r.ad.number, title: r.ad.title, phone: r.ad.phone, months: r.months, amountMinor: r.amountMinor, status: r.status as AdPaymentDecision, reason: r.reason,
        decidedAt: (r.decidedAt ?? r.createdAt).toISOString(), by: r.decidedBy ? (names.get(r.decidedBy) ?? actorWords().unknown) : null,
      })),
      total, page: n, pageSize: PAGE, cashedMinor: cashed._sum.amountMinor ?? 0,
    };
  }
}
