import { Injectable } from '@nestjs/common';
import type {
  ActorRef, ChangeSeatsInput, CurrencyInfo, FarmSubscriptionPage, OfferInput, PlatformFarmDetail, PlatformFarmPage, PlatformFarmRow, PlatformOverview, PlatformSettings, PlatformSettingsInput,
  RenewInput, ResumeInput, SubscriptionReasonInput, SubscriptionStateCode,
} from '@guettgui/contracts';
import { addDays, addMonths, localDateOf, type LocalDate } from '@guettgui/domain';
import { Clock } from '../../../core/clock';
import { Context } from '../../../core/context';
import { notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { type Db, PrismaService } from '../../../core/prisma.service';
import { IdentityFacade, type PlatformFarmIdentity } from '../../identity/facade';
import { REVERSIBLE } from '../../subscription/application/subscription.service';
import { SubscriptionFacade } from '../../subscription/facade';

const PAGE_SIZE = 25;
const STATES: SubscriptionStateCode[] = ['TRIAL', 'ACTIVE', 'GRACE', 'EXPIRED', 'FREE', 'SUSPENDED'];
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityFacade,
    private readonly facade: SubscriptionFacade,
    private readonly time: FarmTime,
    private readonly clock: Clock,
  ) {}

  private get subscriptions() {
    return this.facade.service;
  }

  async overview(): Promise<PlatformOverview> {
    const today = await this.time.today();
    const month = today.slice(0, 7);
    const from = `${month}-01` as LocalDate;
    const [rows, revenue, currencies] = await Promise.all([this.rows(), this.subscriptions.revenue(from, addDays(addMonths(from, 1), -1)), this.currencies()]);
    const counts = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<SubscriptionStateCode, number>;
    for (const r of rows) counts[r.subscription.state]++;
    return {
      counts,
      month,
      revenue: revenue.flatMap((r) => {
        const currency = currencies.get(r.currencyCode);
        return currency ? [{ currency, amountMinor: r.amountMinor, count: r.count }] : [];
      }),
      toRenew: rows.filter((r) => r.subscription.remind).sort((a, b) => (a.subscription.endsOn ?? '').localeCompare(b.subscription.endsOn ?? '')),
    };
  }

  async farms(input: { q?: string; state?: string; page?: string }): Promise<PlatformFarmPage> {
    const page = Number(input.page ?? 1);
    if (!Number.isInteger(page) || page < 1 || (input.state && !STATES.includes(input.state as SubscriptionStateCode))) unprocessable('VALIDATION_FAILED', 'Filtre invalide');
    const q = plain((input.q ?? '').trim());
    const digits = q.replace(/\D/g, '');
    const matches = (await this.rows()).filter((r) =>
      (!input.state || r.subscription.state === input.state)
      && (!q || [r.name, r.owner?.name, r.owner?.email].some((t) => t && plain(t).includes(q)) || (digits.length >= 3 && !!r.owner?.phone?.includes(digits))));
    return { items: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: matches.length, page, pageSize: PAGE_SIZE };
  }

  async farm(id: string): Promise<PlatformFarmDetail> {
    const farm = await this.identityOf(id);
    const today = this.todayOf(farm);
    const [sub, settings, currencies, members, events, paymentMethods] = await Promise.all([
      this.subscriptions.find(id), this.subscriptions.settings(), this.currencies(), this.identity.platformMembers(id), this.subscriptions.events(id), this.identity.countryPaymentMethods(farm.countryCode),
    ]);
    const tariffs = await this.subscriptions.tariffs(currencies);
    const names = await this.identity.userNames([...events.flatMap((e) => [e.createdBy, e.cancelledBy]), sub?.createdBy, sub?.updatedBy].filter((x): x is string => !!x));
    const actor = (userId: string | null | undefined): ActorRef => (userId ? { id: userId, name: names.get(userId) ?? 'Compte inconnu' } : { id: 'system', name: 'Système' });
    const last = events.find((e) => !e.cancelledAt && REVERSIBLE.includes(e.type))?.id;
    return {
      ...this.row(farm, this.subscriptions.toView(sub, today, settings, farm.activeMembers)),
      today,
      currency: this.currency(currencies, farm.currencyCode),
      tariff: tariffs.find((t) => t.currency.code === farm.currencyCode) ?? null,
      durations: this.subscriptions.durations(settings),
      graceDays: settings.graceDays,
      reminderDays: settings.reminderDays,
      paymentMethods,
      members,
      events: events.map((e) => ({ ...this.subscriptions.toEvent(e, currencies), by: actor(e.createdBy), cancelledBy: e.cancelledBy ? actor(e.cancelledBy) : null, cancellable: e.id === last })),
      suspendReason: sub?.suspendReason ?? null,
      meta: { createdAt: (sub?.createdAt ?? farm.createdAt).toISOString(), createdBy: actor(sub?.createdBy), updatedAt: (sub?.updatedAt ?? farm.createdAt).toISOString(), updatedBy: actor(sub?.updatedBy), version: sub?.version ?? 1 },
    };
  }

  async renew(id: string, input: RenewInput): Promise<PlatformFarmDetail> {
    const farm = await this.identityOf(id);
    await this.subscriptions.renew(farm, this.todayOf(farm), input, await this.methodLabel(farm, input.methodCode, input.reference), this.counter(id));
    return this.farm(id);
  }

  async changeSeats(id: string, input: ChangeSeatsInput): Promise<PlatformFarmDetail> {
    const farm = await this.identityOf(id);
    const label = input.amountMinor > 0 ? await this.methodLabel(farm, input.methodCode!, input.reference) : null;
    await this.subscriptions.changeSeats(farm, this.todayOf(farm), input, label, this.counter(id));
    return this.farm(id);
  }

  async offer(id: string, input: OfferInput): Promise<PlatformFarmDetail> {
    await this.identityOf(id);
    await this.subscriptions.offer(id, input.version, input.note);
    return this.farm(id);
  }

  async suspend(id: string, input: SubscriptionReasonInput): Promise<PlatformFarmDetail> {
    await this.identityOf(id);
    await this.subscriptions.suspend(id, input.version, input.reason);
    return this.farm(id);
  }

  async resume(id: string, input: ResumeInput): Promise<PlatformFarmDetail> {
    await this.identityOf(id);
    await this.subscriptions.resume(id, input.version);
    return this.farm(id);
  }

  async cancel(id: string, eventId: string, input: SubscriptionReasonInput): Promise<PlatformFarmDetail> {
    await this.identityOf(id);
    await this.subscriptions.cancel(id, eventId, input.version, input.reason, this.counter(id));
    return this.farm(id);
  }

  async passwordLink(id: string, userId: string): Promise<{ link: string; expiresAt: string }> {
    await this.identityOf(id);
    return this.prisma.tx(async (db) => {
      const { link, expiresAt, fullName } = await this.identity.createPasswordLink(db, id, userId);
      await this.subscriptions.passwordLinkCreated(db, id, fullName);
      return { link, expiresAt: expiresAt.toISOString() };
    });
  }

  async settings(): Promise<PlatformSettings> {
    const [s, currencies] = await Promise.all([this.subscriptions.settings(), this.currencies()]);
    const names = await this.identity.userNames([s.createdBy, s.updatedBy].filter((x): x is string => !!x));
    const actor = (id: string | null): ActorRef => (id ? { id, name: names.get(id) ?? 'Compte inconnu' } : { id: 'system', name: 'Système' });
    return {
      trialDays: s.trialDays, graceDays: s.graceDays, reminderDays: s.reminderDays, durations: this.subscriptions.durations(s), paymentInfo: s.paymentInfo, contactPhone: s.contactPhone,
      tariffs: await this.subscriptions.tariffs(currencies),
      currencies: [...currencies.values()],
      meta: { createdAt: s.createdAt.toISOString(), createdBy: actor(s.createdBy), updatedAt: s.updatedAt.toISOString(), updatedBy: actor(s.updatedBy), version: s.version },
    };
  }

  async saveSettings(input: PlatformSettingsInput): Promise<PlatformSettings> {
    await this.subscriptions.saveSettings(input);
    return this.settings();
  }

  /** Page de l'éleveur connecté : son état, les prix de sa devise, comment payer, ses paiements. */
  async farmPage(): Promise<FarmSubscriptionPage> {
    const farmId = Context.farmId();
    const farm = await this.identityOf(farmId);
    const [settings, currencies, sub, events] = await Promise.all([this.subscriptions.settings(), this.currencies(), this.subscriptions.find(farmId), this.subscriptions.events(farmId, true)]);
    return {
      subscription: this.subscriptions.toView(sub, this.todayOf(farm), settings, farm.activeMembers),
      tariff: (await this.subscriptions.tariffs(currencies)).find((t) => t.currency.code === farm.currencyCode) ?? null,
      durations: this.subscriptions.durations(settings),
      paymentInfo: settings.paymentInfo,
      contactPhone: settings.contactPhone,
      // La note est pour l'administrateur : elle ne sort pas du tableau de bord.
      payments: events.map((e) => ({ ...this.subscriptions.toEvent(e, currencies), note: null })),
    };
  }

  private async rows(): Promise<PlatformFarmRow[]> {
    const [farms, subs, settings] = await Promise.all([this.identity.platformFarms(), this.subscriptions.all(), this.subscriptions.settings()]);
    return farms.map((f) => this.row(f, this.subscriptions.toView(subs.get(f.id) ?? null, this.todayOf(f), settings, f.activeMembers)));
  }

  private row(f: PlatformFarmIdentity, subscription: PlatformFarmRow['subscription']): PlatformFarmRow {
    return { id: f.id, name: f.name, countryCode: f.countryCode, createdAt: f.createdAt.toISOString(), lastSeenAt: f.lastSeenAt?.toISOString() ?? null, owner: f.owner, subscription };
  }

  private async identityOf(id: string): Promise<PlatformFarmIdentity> {
    return (await this.identity.platformFarms(id))[0] ?? notFound('Élevage');
  }

  private todayOf(farm: { timezone: string }): LocalDate {
    return localDateOf(this.clock.now(), farm.timezone);
  }

  private counter(farmId: string): (db: Db) => Promise<number> {
    return (db) => this.identity.activeMembers(db, farmId);
  }

  private async currencies(): Promise<Map<string, CurrencyInfo>> {
    return new Map((await this.identity.currencies()).map((c) => [c.code, c]));
  }

  private currency(all: Map<string, CurrencyInfo>, code: string): CurrencyInfo {
    return all.get(code) ?? { code, minorUnits: 2, displaySymbol: code };
  }

  private async methodLabel(farm: PlatformFarmIdentity, code: string, reference?: string): Promise<string> {
    const method = (await this.identity.countryPaymentMethods(farm.countryCode)).find((m) => m.code === code);
    if (!method) unprocessable('VALIDATION_FAILED', 'Moyen de paiement inconnu');
    if (method.requiresReference && !reference) unprocessable('VALIDATION_FAILED', `Indiquez la référence du paiement ${method.label}`);
    return method.label;
  }
}
