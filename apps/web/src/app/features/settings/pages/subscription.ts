import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import type { FarmSubscriptionPage, SubscriptionView } from '@guettgui/contracts';
import { subscriptionPrice } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, StateView, Stepper } from '../../../shared/ui';
import { serverText } from '../../../core/i18n/server-text';

/** Abonnement de l'élevage : où il en est, combien coûte la suite, comment payer (F-22-1). */
@Component({
  selector: 'gg-subscription',
  imports: [Icon, LabelPipe, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'subscription' | label: 'title'" />
    <div class="page">
      @if (q.data(); as d) {
        <section class="hero !min-h-0 gap-1">
          <span class="text-[14px] text-mint">{{ 'subscription.state' | label: d.subscription.state }}</span>
          <b class="text-[21px] leading-7">{{ headline(d.subscription) }}</b>
          <span class="text-[14px] text-mint">{{ seatsText(d.subscription) }}</span>
        </section>
        @if (!d.subscription.writable) { <p class="alert alert-bad mt-3.5">{{ 'subscription' | label: 'locked' }}</p> }

        @if (d.subscription.kind !== 'FREE') {
          <h2 class="section-title">{{ 'subscription' | label: 'price' }}</h2>
          <div class="card">
            <div class="flex items-center justify-between gap-3">
              <span class="font-semibold">{{ 'subscription' | label: 'people' }}</span>
              <gg-stepper [(value)]="seats" [min]="1" [max]="500" [label]="'subscription' | label: 'people'" />
            </div>
            @if (prices().length) {
              <dl class="mt-4 flex flex-col">
                @for (p of prices(); track p.months) {
                  <div class="flex items-baseline justify-between gap-3 border-t border-line py-3"><dt>{{ p.label }}</dt><dd class="tnum text-[17px] font-bold">{{ p.price }}</dd></div>
                }
              </dl>
            } @else { <p class="hint mt-3">{{ 'subscription' | label: 'noPrice' }}</p> }
          </div>
          @if (d.paymentInfo) {
            <h2 class="section-title">{{ 'subscription' | label: 'pay' }}</h2>
            <p class="card whitespace-pre-line">{{ d.paymentInfo }}</p>
          }
          @if (d.contactPhone) {
            <a class="btn btn-primary mt-3.5" [href]="askLink(d.contactPhone)" target="_blank" rel="noopener"><gg-icon name="send" [size]="20" />{{ 'subscription' | label: 'ask' }}</a>
          }
        }

        @if (payments().length) {
          <h2 class="section-title">{{ 'subscription' | label: 'payments' }}</h2>
          <div class="card-flush">
            @for (p of payments(); track p.id) {
              <div class="row"><span class="tile"><gg-icon name="cash" [size]="21" /></span>
                <span class="row-main"><span class="row-title block tnum">{{ p.amount }}</span><span class="row-sub block">{{ p.detail }}</span></span></div>
            }
          </div>
        }
      } @else if (q.isError()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''"><button retry class="btn btn-outline" (click)="q.refetch()">{{ 'common' | label: 'retry' }}</button></gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class SubscriptionPage {
  private readonly session = inject(Session);
  private readonly fmt = inject(Format);
  private readonly t = inject(TranslocoService);
  protected readonly q = query<FarmSubscriptionPage>(() => ['subscription'], () => '/subscription');
  protected readonly seats = linkedSignal<number>(() => Math.max(this.q.data()?.subscription.seats ?? 0, this.q.data()?.subscription.seatsUsed ?? 1, 1));

  protected readonly prices = computed(() => {
    const d = this.q.data();
    if (!d?.tariff) return [];
    const { tariff } = d;
    return d.durations.map((x) => ({
      months: x.months,
      label: this.t.translate<string>(x.discountPercent ? 'subscription.durationOff' : 'subscription.duration', { months: x.months, percent: x.discountPercent }),
      price: this.fmt.money(subscriptionPrice(tariff, this.seats(), x.months, x.discountPercent)),
    }));
  });

  protected readonly payments = computed(() => (this.q.data()?.payments ?? []).filter((e) => e.amountMinor !== null && !e.cancelledAt).map((e) => ({
    id: e.id,
    amount: this.fmt.money(e.amountMinor),
    detail: [e.paidOn ? this.fmt.day(e.paidOn, { relative: false }) : null, e.methodLabel ? serverText(e.methodLabel) : null, e.endsOn ? this.t.translate<string>('subscription.paidUntil', { date: this.date(e.endsOn) }) : null].filter(Boolean).join(', '),
  })));

  constructor() {
    // Un renouvellement vient d'être fait à distance : la page ouverte rend aussitôt les saisies.
    void this.session.reload().catch(() => null);
  }

  protected headline(s: SubscriptionView): string {
    if (s.state === 'SUSPENDED') return this.t.translate('subscription.suspended');
    if (!s.endsOn) return this.t.translate('subscription.noEnd');
    return this.t.translate((s.daysLeft ?? 0) < 0 ? 'subscription.endedOn' : 'subscription.until', { date: this.date(s.endsOn) });
  }

  protected seatsText(s: SubscriptionView): string {
    return s.seats === null ? this.t.translate('subscription.seatsFree', { used: s.seatsUsed }) : this.t.translate('subscription.seats', { used: s.seatsUsed, seats: s.seats });
  }

  protected askLink(phone: string): string {
    const text = this.t.translate<string>('subscription.askMessage', { farm: this.session.farm()?.name, people: this.seats() });
    return `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
  }

  private date(d: string): string {
    return new Intl.DateTimeFormat(this.fmt.dateLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  }
}
