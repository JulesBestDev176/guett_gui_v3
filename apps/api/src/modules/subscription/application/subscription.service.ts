import { Injectable } from '@nestjs/common';
import type { ChangeSeatsInput, CurrencyInfo, PlatformSettingsInput, RenewInput, SubscriptionDuration, SubscriptionEvent as EventDto, SubscriptionTariffView, SubscriptionView } from '@guettgui/contracts';
import { addDays, addedSeatsPrice, localDateOf, renewalPeriod, subscriptionPrice, subscriptionStatus, type LocalDate, type SubscriptionPolicy, type SubscriptionStatus, type SubscriptionTerms } from '@guettgui/domain';
import { AuditService, touched } from '../../../core/audit.service';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { fromLocal, iso, toLocal } from '../../../core/dates';
import { conflict, DomainError, notFound } from '../../../core/errors';
import { checkVersion } from '../../../core/meta.service';
import { type Db, PrismaService } from '../../../core/prisma.service';
import type { PlatformSettings, Subscription, SubscriptionEvent, SubscriptionEventType } from '../../../generated/prisma/client';

/** Valeurs remises en place quand une opération est annulée. */
interface Snapshot {
  kind: Subscription['kind'];
  endsOn: string | null;
  seats: number | null;
  suspendedAt: string | null;
  suspendReason: string | null;
}

/** Opérations qui changent l'abonnement, donc annulables ; l'essai et le lien de mot de passe ne le sont pas. */
export const REVERSIBLE: SubscriptionEventType[] = ['RENEWED', 'SEATS_CHANGED', 'OFFERED', 'SUSPENDED', 'RESUMED'];
const PAGE = '/parametres/abonnement';
const NO_ROW = { kind: 'FREE' as const, endsOn: null, seats: null, suspendedAt: null };

@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService, private readonly clock: Clock, private readonly audit: AuditService) {}

  // ---- Lecture ----

  settings(db: Db | PrismaService = this.prisma): Promise<PlatformSettings> {
    return db.platformSettings.findUniqueOrThrow({ where: { id: 1 } });
  }

  terms(row: Pick<Subscription, 'kind' | 'endsOn' | 'suspendedAt'>): SubscriptionTerms {
    return { kind: row.kind, endsOn: toLocal(row.endsOn), suspended: !!row.suspendedAt };
  }

  toView(row: Pick<Subscription, 'kind' | 'endsOn' | 'suspendedAt' | 'seats'> | null, today: LocalDate, policy: SubscriptionPolicy, seatsUsed: number): SubscriptionView {
    // Sans ligne (élevage créé pendant la mise à jour) : offert, jamais bloqué par erreur.
    const r = row ?? NO_ROW;
    return { kind: r.kind, endsOn: toLocal(r.endsOn), seats: r.seats, seatsUsed, ...subscriptionStatus(this.terms(r), today, policy) };
  }

  async status(farmId: string, today: LocalDate): Promise<SubscriptionStatus> {
    const [row, policy] = await Promise.all([this.prisma.subscription.findUnique({ where: { farmId } }), this.settings()]);
    return subscriptionStatus(this.terms(row ?? NO_ROW), today, policy);
  }

  async view(farmId: string, today: LocalDate, seatsUsed: number): Promise<SubscriptionView> {
    const [row, policy] = await Promise.all([this.prisma.subscription.findUnique({ where: { farmId } }), this.settings()]);
    return this.toView(row, today, policy, seatsUsed);
  }

  find(farmId: string): Promise<Subscription | null> {
    return this.prisma.subscription.findUnique({ where: { farmId } });
  }

  async all(): Promise<Map<string, Subscription>> {
    return new Map((await this.prisma.subscription.findMany()).map((s) => [s.farmId, s]));
  }

  events(farmId: string, onlyPayments = false): Promise<SubscriptionEvent[]> {
    return this.prisma.subscriptionEvent.findMany({
      where: { farmId, ...(onlyPayments ? { type: { in: ['RENEWED', 'SEATS_CHANGED'] }, cancelledAt: null } : {}) },
      orderBy: { id: 'desc' },
      take: 200,
    });
  }

  toEvent(e: SubscriptionEvent, currencies: Map<string, CurrencyInfo>): EventDto {
    return {
      id: e.id, type: e.type, at: e.createdAt.toISOString(), startsOn: toLocal(e.startsOn), endsOn: toLocal(e.endsOn), months: e.months, seats: e.seats,
      amountMinor: e.amountMinor, computedMinor: e.computedMinor, currency: (e.currencyCode && currencies.get(e.currencyCode)) || null,
      methodLabel: e.methodLabel, reference: e.reference, paidOn: toLocal(e.paidOn), note: e.note, cancelledAt: iso(e.cancelledAt), cancelReason: e.cancelReason,
    };
  }

  durations(s: PlatformSettings): SubscriptionDuration[] {
    return (s.durations as unknown as SubscriptionDuration[]).slice().sort((a, b) => a.months - b.months);
  }

  async tariffs(currencies: Map<string, CurrencyInfo>): Promise<SubscriptionTariffView[]> {
    const rows = await this.prisma.platformTariff.findMany({ orderBy: { currencyCode: 'asc' } });
    return rows.flatMap((t) => {
      const currency = currencies.get(t.currencyCode);
      return currency ? [{ currency, baseMinor: t.baseMinor, perSeatMinor: t.perSeatMinor }] : [];
    });
  }

  /** Encaissements d'un mois civil, opérations annulées exclues. */
  async revenue(from: LocalDate, to: LocalDate): Promise<Array<{ currencyCode: string; amountMinor: number; count: number }>> {
    const rows = await this.prisma.subscriptionEvent.groupBy({
      by: ['currencyCode'],
      where: { cancelledAt: null, amountMinor: { gt: 0 }, paidOn: { gte: fromLocal(from), lte: fromLocal(to) } },
      _sum: { amountMinor: true },
      _count: true,
    });
    return rows.flatMap((r) => (r.currencyCode ? [{ currencyCode: r.currencyCode, amountMinor: r._sum.amountMinor ?? 0, count: r._count }] : []));
  }

  // ---- Côté élevage ----

  async startTrial(db: Db, farm: { id: string; timezone: string }, userId: string): Promise<void> {
    const { trialDays } = await this.settings(db);
    const today = localDateOf(this.clock.now(), farm.timezone);
    const endsOn = fromLocal(addDays(today, trialDays - 1));
    await db.subscription.create({ data: { farmId: farm.id, kind: 'TRIAL', endsOn, createdBy: userId, updatedBy: userId } });
    await db.subscriptionEvent.create({ data: { farmId: farm.id, type: 'TRIAL_STARTED', startsOn: fromLocal(today), endsOn, before: {}, createdBy: userId } });
  }

  async takeSeat(db: Db, farmId: string, activeMembers: () => Promise<number>): Promise<void> {
    const row = await this.lock(db, farmId);
    if (row.seats === null || (await activeMembers()) < row.seats) return;
    conflict('SEATS_FULL', `Votre abonnement comprend ${row.seats} ${row.seats > 1 ? 'places, toutes prises' : 'place, déjà prise'} : demandez une place de plus`);
  }

  // ---- Côté plateforme : chaque opération verrouille l'abonnement, vérifie sa version et garde l'état d'avant ----

  async renew(farm: { id: string; currencyCode: string }, today: LocalDate, input: RenewInput, methodLabel: string, activeMembers: (db: Db) => Promise<number>): Promise<void> {
    await this.change(farm.id, input.version, async (db, row) => {
      await this.assertSeats(input.seats, await activeMembers(db));
      const settings = await this.settings(db);
      const tariff = await db.platformTariff.findUnique({ where: { currencyCode: farm.currencyCode } });
      const discountPercent = this.durations(settings).find((d) => d.months === input.months)?.discountPercent ?? 0;
      const period = renewalPeriod(this.terms(row), today, input.months, settings);
      return {
        data: { kind: 'PAID', endsOn: fromLocal(period.endsOn), seats: input.seats },
        event: {
          type: 'RENEWED', startsOn: fromLocal(period.startsOn), endsOn: fromLocal(period.endsOn), months: input.months, seats: input.seats,
          amountMinor: input.amountMinor, computedMinor: tariff && subscriptionPrice(tariff, input.seats, input.months, discountPercent), currencyCode: farm.currencyCode,
          // Le tarif du jour est copié (R-T-9) : le changer plus tard ne réécrit pas le passé.
          tariff: tariff ? { baseMinor: tariff.baseMinor, perSeatMinor: tariff.perSeatMinor, discountPercent } : undefined,
          methodLabel, reference: input.reference || null, paidOn: fromLocal(input.paidOn), note: input.note || null,
        },
        summary: `a renouvelé l’abonnement jusqu’au ${frDate(period.endsOn)}`,
      };
    });
  }

  async changeSeats(farm: { id: string; currencyCode: string }, today: LocalDate, input: ChangeSeatsInput, methodLabel: string | null, activeMembers: (db: Db) => Promise<number>): Promise<void> {
    await this.change(farm.id, input.version, async (db, row) => {
      await this.assertSeats(input.seats, await activeMembers(db));
      const tariff = await db.platformTariff.findUnique({ where: { currencyCode: farm.currencyCode } });
      const { daysLeft } = subscriptionStatus(this.terms(row), today, await this.settings(db));
      return {
        data: { seats: input.seats },
        event: {
          type: 'SEATS_CHANGED', seats: input.seats, amountMinor: input.amountMinor, computedMinor: tariff && row.seats !== null && daysLeft !== null ? addedSeatsPrice(tariff, input.seats - row.seats, daysLeft) : null,
          currencyCode: farm.currencyCode, methodLabel, reference: input.reference || null, paidOn: fromLocal(input.paidOn), note: input.note || null,
        },
        summary: `a passé l’abonnement à ${input.seats} ${input.seats > 1 ? 'places' : 'place'}`,
      };
    });
  }

  async offer(farmId: string, version: number, note?: string): Promise<void> {
    await this.change(farmId, version, async () => ({
      data: { kind: 'FREE', endsOn: null, seats: null },
      event: { type: 'OFFERED', note: note || null },
      summary: 'a offert l’abonnement, sans date de fin',
    }));
  }

  async suspend(farmId: string, version: number, reason: string): Promise<void> {
    await this.change(farmId, version, async (_db, row) => {
      if (row.suspendedAt) conflict('INVALID_STATE', 'Cet élevage est déjà suspendu');
      return { data: { suspendedAt: this.clock.now(), suspendReason: reason }, event: { type: 'SUSPENDED', note: reason }, summary: 'a suspendu l’accès de l’élevage' };
    });
  }

  async resume(farmId: string, version: number): Promise<void> {
    await this.change(farmId, version, async (_db, row) => {
      if (!row.suspendedAt) conflict('INVALID_STATE', 'Cet élevage n’est pas suspendu');
      return { data: { suspendedAt: null, suspendReason: null }, event: { type: 'RESUMED' }, summary: 'a rétabli l’accès de l’élevage' };
    });
  }

  /** Annule la dernière opération en vigueur et remet l'abonnement dans son état d'avant (R-AB-6). */
  async cancel(farmId: string, eventId: string, version: number, reason: string, activeMembers: (db: Db) => Promise<number>): Promise<void> {
    await this.prisma.tx(async (db) => {
      const row = await this.lock(db, farmId);
      this.assertVersion(row, version);
      const last = await db.subscriptionEvent.findFirst({ where: { farmId, cancelledAt: null, type: { in: REVERSIBLE } }, orderBy: { id: 'desc' } });
      if (!(await db.subscriptionEvent.findFirst({ where: { id: eventId, farmId }, select: { id: true } }))) notFound('Opération');
      if (last?.id !== eventId) conflict('INVALID_STATE', 'Seule la dernière opération peut être annulée');
      const before = last.before as unknown as Snapshot;
      if (before.seats !== null) await this.assertSeats(before.seats, await activeMembers(db));
      await db.subscriptionEvent.update({ where: { id: eventId }, data: { cancelledAt: this.clock.now(), cancelledBy: Context.userId(), cancelReason: reason } });
      await db.subscription.update({
        where: { farmId },
        data: { kind: before.kind, endsOn: fromLocal(before.endsOn), seats: before.seats, suspendedAt: before.suspendedAt ? new Date(before.suspendedAt) : null, suspendReason: before.suspendReason, ...touched() },
      });
      await this.journal(db, farmId, row.id, 'a annulé la dernière opération d’abonnement', reason);
    });
  }

  /** Trace d'un lien de mot de passe : visible par la plateforme et par l'élevage. */
  async passwordLinkCreated(db: Db, farmId: string, fullName: string): Promise<void> {
    const row = await this.lock(db, farmId);
    await db.subscriptionEvent.create({ data: { farmId, type: 'PASSWORD_LINK', note: fullName, before: {}, createdBy: Context.userId() } });
    await this.journal(db, farmId, row.id, `a créé un lien de nouveau mot de passe pour ${fullName}`);
  }

  async saveSettings(input: PlatformSettingsInput): Promise<void> {
    await this.prisma.tx(async (db) => {
      await db.$queryRaw`SELECT id FROM platform_settings WHERE id = 1 FOR UPDATE`;
      checkVersion(await this.settings(db));
      const known = new Set((await db.currency.findMany({ select: { code: true } })).map((c) => c.code));
      if (input.tariffs.some((t) => !known.has(t.currencyCode))) throw new DomainError(422, 'VALIDATION_FAILED', 'Devise inconnue');
      const { tariffs, ...settings } = input;
      await db.platformSettings.update({ where: { id: 1 }, data: { ...settings, ...touched() } });
      await db.platformTariff.deleteMany({ where: { currencyCode: { notIn: tariffs.map((t) => t.currencyCode) } } });
      for (const t of tariffs) {
        const data = { baseMinor: t.baseMinor, perSeatMinor: t.perSeatMinor, updatedAt: this.clock.now(), updatedBy: Context.userId() };
        await db.platformTariff.upsert({ where: { currencyCode: t.currencyCode }, create: { currencyCode: t.currencyCode, ...data }, update: data });
      }
    });
  }

  private async change(
    farmId: string,
    version: number,
    build: (db: Db, row: Subscription) => Promise<{ data: Partial<Pick<Subscription, 'kind' | 'endsOn' | 'seats' | 'suspendedAt' | 'suspendReason'>>; event: Omit<Parameters<Db['subscriptionEvent']['create']>[0]['data'], 'farmId' | 'before' | 'farm'> & { type: SubscriptionEventType }; summary: string }>,
  ): Promise<void> {
    await this.prisma.tx(async (db) => {
      const row = await this.lock(db, farmId);
      this.assertVersion(row, version);
      const { data, event, summary } = await build(db, row);
      const before: Snapshot = { kind: row.kind, endsOn: toLocal(row.endsOn), seats: row.seats, suspendedAt: iso(row.suspendedAt), suspendReason: row.suspendReason };
      await db.subscription.update({ where: { farmId }, data: { ...data, ...touched() } });
      await db.subscriptionEvent.create({ data: { ...event, farmId, before: before as never, createdBy: Context.userId() } as never });
      await this.journal(db, farmId, row.id, summary, event.note as string | null | undefined);
    });
  }

  private async lock(db: Db, farmId: string): Promise<Subscription> {
    await db.subscription.createMany({ data: [{ farmId, kind: 'FREE' }], skipDuplicates: true });
    await db.$queryRaw`SELECT id FROM subscriptions WHERE farm_id = ${farmId}::uuid FOR UPDATE`;
    return db.subscription.findUniqueOrThrow({ where: { farmId } });
  }

  private assertVersion(row: { version: number }, expected: number): void {
    if (row.version !== expected) throw new DomainError(412, 'VERSION_CONFLICT', 'Cet abonnement a changé entre-temps : rechargez la fiche');
  }

  private async assertSeats(seats: number, active: number): Promise<void> {
    if (seats < active) conflict('SEATS_FULL', `Cet élevage a ${active} comptes actifs : il faut au moins ${active} places`);
  }

  /** Le journal de l'élevage montre l'opération, sans nommer une personne qui n'en est pas membre. */
  private journal(db: Db, farmId: string, id: string, summary: string, reason?: string | null): Promise<void> {
    return this.audit.log(db, { entityType: 'Subscription', entityId: id, summary, route: PAGE, action: 'ACTION', reason }, null, farmId);
  }
}

function frDate(d: LocalDate): string {
  return d.split('-').reverse().join('/');
}
