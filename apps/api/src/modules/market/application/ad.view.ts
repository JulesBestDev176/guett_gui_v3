import { Injectable } from '@nestjs/common';
import type { ActorRef, AdCard, AdminAd, MarketArt, MarketColor, MyAd } from '@guettgui/contracts';
import { MARKET_NAMES, type MarketLanguage, addDays, adState, diffDays, type AdState, type LocalDate } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { fromLocal, toLocal } from '../../../core/dates';
import { PrismaService } from '../../../core/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { IdentityFacade } from '../../identity/facade';
import type { AdMoment } from './ad-settings.service';

const ACTOR_WORDS: Record<MarketLanguage, { seller: string; unknown: string; system: string }> = {
  fr: { seller: 'Annonceur', unknown: 'Compte inconnu', system: 'Système' },
  ar: { seller: 'صاحب الإعلان', unknown: 'حساب غير معروف', system: 'النظام' },
};
/** Qui a fait quoi, quand ce n'est pas un membre de l'équipe. */
export const actorWords = () => ACTOR_WORDS[Context.get().language];

export const CARD_INCLUDE = { category: true, photos: { select: { id: true }, orderBy: [{ sort: 'asc' }, { id: 'asc' }] } } satisfies Prisma.ClassifiedAdInclude;
/** Le paiement le plus récent suffit : une nouvelle demande remplace toujours la précédente. */
export const AD_INCLUDE = { ...CARD_INCLUDE, payments: { orderBy: { id: 'desc' }, take: 1 } } satisfies Prisma.ClassifiedAdInclude;
export const ADMIN_INCLUDE = { ...AD_INCLUDE, events: { orderBy: { id: 'desc' }, take: 30 }, _count: { select: { reports: { where: { handledAt: null } } } } } satisfies Prisma.ClassifiedAdInclude;
type CardRow = Prisma.ClassifiedAdGetPayload<{ include: typeof CARD_INCLUDE }>;
export type AdRow = Prisma.ClassifiedAdGetPayload<{ include: typeof AD_INCLUDE }>;
type AdminRow = Prisma.ClassifiedAdGetPayload<{ include: typeof ADMIN_INCLUDE }>;

export const sellerName = (a: { firstName: string; lastName: string }) => `${a.firstName} ${a.lastName}`.trim();

export const online = (today: LocalDate) => ({ decision: 'OPEN', endsOn: { gte: fromLocal(today) } }) satisfies Prisma.ClassifiedAdWhereInput;
/** Ce que le public voit : les annonces en ligne, et quelques jours celles qui viennent d'être vendues (R-PA-4, R-PA-7). */
export const visible = ({ now, today, settings }: AdMoment) => ({
  OR: [online(today), { decision: 'SOLD', endsOn: { gte: fromLocal(today) }, soldAt: { gt: new Date(now.getTime() - settings.soldDays * 86_400_000) } }],
}) satisfies Prisma.ClassifiedAdWhereInput;

export const stateOf = (a: Pick<AdRow, 'decision' | 'endsOn' | 'payments'>, today: LocalDate): AdState =>
  adState({ decision: a.decision, endsOn: toLocal(a.endsOn), lastPayment: a.payments[0]?.status ?? null }, today);

@Injectable()
export class AdView {
  constructor(private readonly prisma: PrismaService, private readonly identity: IdentityFacade) {}

  card(a: CardRow): AdCard {
    return {
      id: a.id, title: a.title, priceMinor: a.priceMinor, categoryCode: a.categoryCode, color: a.category.color as MarketColor, art: a.category.art as MarketArt,
      region: a.region, city: a.city, photos: a.photos.map((p) => p.id), sold: a.decision === 'SOLD',
    };
  }

  mine(a: AdRow, today: LocalDate, names: Map<string, string> = new Map()): MyAd {
    const last = a.payments[0];
    const state = stateOf(a, today);
    const endsOn = toLocal(a.endsOn);
    // Sans compte, l'auteur est « l'annonceur » ; un nom signale une action de l'administration (ADR 0011).
    const actor = (id: string | null): ActorRef => (id ? { id, name: names.get(id) ?? MARKET_NAMES[Context.get().language] } : { id: 'advertiser', name: actorWords().seller });
    return {
      ...this.card(a), number: a.number, firstName: a.firstName, lastName: a.lastName, about: a.about, state, endsOn, daysLeft: state === 'ONLINE' && endsOn ? diffDays(endsOn, today) : null, views: a.views, contacts: a.contacts,
      pending: last?.status === 'PENDING' ? { months: last.months, amountMinor: last.amountMinor } : null,
      reason: state === 'BLOCKED' ? a.decisionReason : last?.status === 'REFUSED' ? last.reason : null,
      meta: { createdAt: a.createdAt.toISOString(), createdBy: actor(a.createdBy), updatedAt: a.updatedAt.toISOString(), updatedBy: actor(a.updatedBy), version: a.version },
    };
  }

  async admin(rows: AdminRow[], today: LocalDate): Promise<AdminAd[]> {
    const ids = rows.flatMap((a) => [a.updatedBy, ...a.events.map((e) => e.byUserId)]).filter((x): x is string => !!x);
    const [names, blocked] = await Promise.all([
      this.identity.userNames(ids),
      this.prisma.blockedPhone.findMany({ where: { phone: { in: rows.map((a) => a.phone) }, liftedAt: null }, select: { phone: true } }),
    ]);
    const phones = new Set(blocked.map((b) => b.phone));
    return rows.map((a) => ({
      ...this.mine(a, today, names), phone: a.phone, phoneVerified: !!a.phoneVerifiedAt, phoneBlocked: phones.has(a.phone), reports: a._count.reports,
      history: a.events.map((e) => ({ action: e.action, at: e.at.toISOString(), by: e.byUserId ? (names.get(e.byUserId) ?? actorWords().unknown) : actorWords().seller, detail: e.detail })),
    }));
  }
}

/** Filtre d'un état pour la liste de l'administration. « Terminée » y reprend aussi les refusées : dans les deux cas, l'annonce est hors ligne faute de paiement. */
export function whereState(state: AdState, today: LocalDate): Prisma.ClassifiedAdWhereInput {
  const over: Prisma.ClassifiedAdWhereInput = { decision: 'OPEN', OR: [{ endsOn: null }, { endsOn: { lte: fromLocal(addDays(today, -1)) } }] };
  switch (state) {
    case 'ONLINE': return online(today);
    case 'WAITING': return { ...over, payments: { some: { status: 'PENDING' } } };
    case 'REFUSED': return { ...over, payments: { some: { status: 'REFUSED' }, none: { status: 'PENDING' } } };
    case 'ENDED': return { ...over, payments: { none: { status: 'PENDING' } } };
    default: return { decision: state };
  }
}
