import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { addDays } from '@guettgui/domain';
import { RouterLink } from '@angular/router';
import type { CashSummary, Expense, MoneySummary } from '@guettgui/contracts';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, Avatar, Icon, PageHeader, PathSteps, Scene, Segmented, StateView, type PathStep } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { serverText } from '../../../core/i18n/server-text';

const STEPS = ['mois', 'depenses', 'encaisser', 'caisse'] as const;

/** Onglet Argent : ce qui reste, où il part, qui doit encore, et les espèces en caisse. */
@Component({
  selector: 'gg-money',
  imports: [Pager, RouterLink, Art, Avatar, Icon, PageHeader, PathSteps, Scene, Segmented, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .round { display: flex; align-items: center; justify-content: center; width: 46px; height: 46px; border: 1.5px solid var(--color-line-strong); border-radius: 50%; background: #fff; color: var(--color-brand-text); }
    .round:disabled { opacity: 0.35; }
  `,
  template: `
    <gg-page-header [title]="tr('common.money')" [main]="true" />
    <gg-scene name="money" class="tab-scene" [step]="step()" (swiped)="turn($event)" />
    <div class="page">
      <gg-path-steps [steps]="path()" [(step)]="step" [label]="tr('pages.money.panel')" class="-mx-2.5" />

      <section class="panel" aria-labelledby="panel-title">
        <div class="panel-head">
          @switch (step()) {
            @case (0) { <div><h2 id="panel-title" class="first-letter:uppercase">{{ periodLabel() }}</h2><p>{{ tr('pages.money.inOut') }}</p></div> }
            @case (1) { <div><h2 id="panel-title">{{ tr('pages.money.expenses') }}</h2><p class="first-letter:uppercase">{{ periodLabel() }}</p></div> }
            @case (2) { <div><h2 id="panel-title">{{ tr('pages.money.toCollect') }}</h2><p>{{ tr('pages.money.owedHint') }}</p></div> }
            @default { <div><h2 id="panel-title">{{ tr('common.cash') }}</h2><p>{{ tr('pages.money.cashHint') }}</p></div> }
          }
          @if (session.canWrite()) {
            @if (step() < 2) { <a routerLink="/argent/depense" class="btn btn-solid">{{ tr('common.expense') }}</a> }
            @else if (step() === 3) { <a routerLink="/argent/caisse" class="btn btn-solid">{{ cash.data()?.opening ? tr('pages.money.open') : tr('pages.money.count') }}</a> }
          }
        </div>

        @if (step() < 2) {
          <gg-segmented [options]="periodOptions" [(value)]="period" [label]="tr('pages.money.period')" />
          @if (period() !== 'all') {
            <div class="my-2.5 flex items-center justify-between">
              <button type="button" class="round" [attr.aria-label]="period() === 'year' ? tr('pages.money.previousYear') : period() === 'day' ? tr('pages.money.previousDay') : tr('common.previousMonth')" (click)="shift(-1)"><gg-icon name="back" [size]="20" [stroke]="2.1" /></button>
              <b class="text-[16px] first-letter:uppercase" aria-live="polite">{{ periodLabel() }}</b>
              <button type="button" class="round" [attr.aria-label]="period() === 'year' ? tr('pages.money.nextYear') : period() === 'day' ? tr('pages.money.nextDay') : tr('common.nextMonth')" [disabled]="period() === 'year' ? year() >= currentYear : period() === 'day' ? day() >= fmt.today() : month() >= current" (click)="shift(1)"><gg-icon name="chevron" [size]="20" [stroke]="2.1" /></button>
            </div>
          } @else { <div class="h-2.5"></div> }
        }

        @if (q.data(); as s) {
          @switch (step()) {
            @case (0) {
              <div class="card">
                <p class="text-[14px] text-text">{{ s.balanceMinor < 0 ? tr('pages.money.spentMore') : tr('pages.money.left') }}</p>
                <p class="tnum text-[32px] font-bold leading-tight tracking-[-0.02em]" [class.text-brand-text]="s.balanceMinor >= 0" [class.text-bad]="s.balanceMinor < 0">{{ fmt.money(s.balanceMinor) }}</p>
                <dl class="mt-3 grid gap-3">
                  @for (b of bars(s); track b.label) {
                    <div>
                      <div class="flex justify-between text-[15px]"><dt>{{ b.label }}</dt><dd class="tnum font-bold">{{ fmt.money(b.amount) }}</dd></div>
                      <div class="gauge mt-1.5" [class.gauge-expense]="b.expense" aria-hidden="true"><span [style.width.%]="b.width"></span></div>
                    </div>
                  }
                </dl>
              </div>
              @if (s.pendingRecurring.length) {
                <h2 class="section-title">{{ tr('pages.money.toConfirm') }}</h2>
                <div class="card-flush">
                  @for (e of s.pendingRecurring; track e.id) {
                    <div class="row flex-wrap">
                      <span class="tile"><gg-icon [name]="e.category === 'ELECTRICITY' ? 'bolt' : 'clock'" [size]="22" /></span>
                      <span class="row-main"><span class="row-title block">{{ serverText(e.description ?? '') }}</span><span class="row-sub tnum block">{{ fmt.money(e.amountMinor) }}, {{ fmt.day(e.date) }}</span></span>
                      @if (session.canWrite()) {
                        <span class="flex gap-2"><button type="button" class="btn btn-ghost" (click)="confirm.mutate({ id: e.id, skip: true })">{{ tr('pages.money.notThisMonth') }}</button>
                        <button type="button" class="btn btn-soft" (click)="confirm.mutate({ id: e.id, skip: false })">{{ tr('common.paid') }}</button></span>
                      }
                    </div>
                  }
                </div>
              }
              @if (s.byMember.length) {
                <h2 class="section-title">{{ tr('pages.money.byMember') }}</h2>
                <div class="card-flush">
                  @for (m of s.byMember; track m.member.id) {
                    <div class="row"><gg-avatar [name]="m.member.name" [size]="38" /><span class="row-main row-title">{{ m.member.name }}</span>
                      <span class="tnum text-end text-[14px]"><span class="block text-good">{{ tr('pages.money.received', { amount: fmt.money(m.receivedMinor) }) }}</span><span class="block text-text">{{ tr('pages.money.paidOut', { amount: fmt.money(m.paidMinor) }) }}</span></span></div>
                  }
                </div>
              }
            }
            @case (1) {
              @if (s.byCategory.length) {
                <div class="card mb-2.5">
                  <div class="mb-3 flex items-baseline justify-between"><b class="text-[15.5px]">{{ tr('pages.money.whereGoes') }}</b><span class="tnum text-[14px] text-text">{{ fmt.money(s.spentMinor) }}</span></div>
                  @for (c of s.byCategory; track c.category) {
                    <div class="mb-3 last:mb-0">
                      <div class="mb-1.5 flex justify-between text-[15px]"><span>{{ 'expense' | label: c.category }}</span><b class="tnum">{{ fmt.money(c.amountMinor) }}</b></div>
                      <div class="gauge gauge-expense"><span [style.width.%]="s.spentMinor ? (c.amountMinor / s.spentMinor) * 100 : 0"></span></div>
                    </div>
                  }
                </div>
              }
              @if (expenses.data()?.length) {
                <div class="card-flush">
                  @for (e of expenses.data(); track e.id) {
                    <div class="row" [class.opacity-50]="e.status === 'CANCELLED'">
                      <span class="row-main"><span class="row-title block">{{ e.description ? serverText(e.description) : ('expense' | label: e.category) }}</span><span class="row-sub block">{{ details(e) }}</span></span>
                      <b class="tnum whitespace-nowrap">{{ fmt.money(e.amountMinor) }}</b>
                    </div>
                  }
                </div>
              } @else if (expenses.isPending()) { <gg-state kind="loading" /> }
              @else { <gg-state [title]="tr('pages.money.noExpense')" [message]="tr('pages.money.noExpenseHint')" icon="wallet" /> }
              <gg-pager [page]="expenses.page" [hasNext]="expenses.hasNext()" [busy]="expenses.isPending()" />
            }
            @case (2) {
              @if (s.receivables.length) {
                <div class="card-flush">
                  @for (r of s.receivables; track r.customerId) {
                    <a [routerLink]="['/clients', r.customerId]" class="row"><gg-avatar [name]="r.name" [size]="38" /><span class="row-main row-title">{{ r.name }}</span><b class="tnum">{{ fmt.money(r.amountMinor) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" /></a>
                  }
                </div>
              } @else { <gg-state [title]="tr('pages.money.allCollected')" [message]="tr('pages.money.allCollectedHint')" icon="check" /> }
            }
            @default {
              @if (cash.data(); as c) {
                @if (c.opening) {
                  <a routerLink="/argent/caisse" class="hero"><span class="hero-label">{{ tr('common.cashInHand') }}</span><b class="tnum mt-1 text-[30px] leading-tight">{{ fmt.money(c.balanceMinor) }}</b><gg-art name="safe" [size]="62" class="hero-art" /></a>
                  <div class="card-flush mt-2.5">
                    @for (m of c.movements.slice(0, 5); track m.id) {
                      <div class="row"><span class="row-main"><span class="row-title block">{{ serverText(m.label) }}</span><span class="row-sub block">{{ fmt.day(m.date) }}</span></span><b class="tnum whitespace-nowrap" [class.text-good]="m.amountMinor > 0">{{ m.amountMinor > 0 ? '+ ' : '− ' }}{{ fmt.money(abs(m.amountMinor)) }}</b></div>
                    } @empty { <p class="p-4 text-text">{{ tr('common.noMovement') }}</p> }
                  </div>
                } @else { <gg-state [title]="tr('pages.money.cashToCount')" [message]="tr('pages.money.cashToCountHint')" icon="cash" /> }
              } @else { <gg-state kind="loading" /> }
            }
          }
        } @else if (q.isError()) {
          <gg-state kind="error" [message]="tr('pages.money.error')"><button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button></gg-state>
        } @else { <gg-state kind="loading" /> }
      </section>

      <nav class="actions" [attr.aria-label]="tr('pages.money.cashAndReports')">
        <a routerLink="/argent/caisse" class="action"><span class="tile"><gg-icon name="cash" [size]="22" /></span>{{ tr('common.cash') }}</a>
        <a routerLink="/bilans" class="action"><span class="tile"><gg-icon name="chart" [size]="22" /></span>{{ tr('common.reports') }}</a>
        <a routerLink="/stocks" class="action"><span class="tile"><gg-icon name="box" [size]="22" /></span>{{ tr('common.stocks') }}</a>
      </nav>
    </div>
  `,
})
export class MoneyPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly abs = Math.abs;
  /** Étape demandée par l'adresse (?voir=encaisser), sinon le mois. */
  readonly voir = input<string>();
  protected readonly step = linkedSignal(() => Math.max(0, STEPS.indexOf(this.voir() as (typeof STEPS)[number])));
  protected readonly current = this.fmt.today().slice(0, 7);
  protected readonly month = signal(this.current);
  protected readonly day = signal(this.fmt.today());
  protected readonly currentYear = Number(this.current.slice(0, 4));
  protected readonly year = signal(this.currentYear);
  protected readonly period = signal<string | null>('month');
  protected readonly periodOptions = [
    { value: 'day', label: tr('pages.money.day') },
    { value: 'month', label: tr('common.month') },
    { value: 'year', label: tr('pages.money.year') },
    { value: 'all', label: tr('common.everything') },
  ];
  protected readonly periodKey = computed(() => this.period() === 'all' ? 'all'
    : this.period() === 'year' ? String(this.year()).padStart(4, '0') : this.period() === 'day' ? this.day() : this.month());
  protected readonly q = query<MoneySummary>(() => ['money', this.periodKey()], () => '/money/summary', () => ({ month: this.periodKey() }));
  protected readonly expenses = pagedQuery<Expense>(() => ['expenses', this.periodKey()], () => '/expenses', () => ({ month: this.periodKey() }));
  protected readonly monthLabel = computed(() => new Intl.DateTimeFormat(this.fmt.dateLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${this.month()}-15T12:00:00Z`)));
  protected readonly confirm = command((api, x: { id: string; skip: boolean }) => api.post(`/expenses/${x.id}/confirm`, { skip: x.skip }), { success: (_o, x) => (x.skip ? tr('pages.money.skipped') : tr('pages.money.confirmed')) });

  protected readonly cash = query<CashSummary & { hasNext: boolean }>(() => ['cash'], () => '/money/cash', () => ({ page: 1 }));
  protected readonly periodLabel = computed(() => this.period() === 'all' ? tr('pages.money.sinceStart')
    : this.period() === 'year' ? String(this.year()) : this.period() === 'day' ? this.fmt.day(this.day()) : this.monthLabel());

  /** Quatre chiffres : le solde et les dépenses de la période, ce qui est dû, la caisse. */
  protected readonly path = computed((): PathStep[] => {
    const s = this.q.data();
    const cash = this.cash.data()?.balanceMinor;
    const due = (s?.receivables ?? []).reduce((a, r) => a + r.amountMinor, 0);
    const balance = s?.balanceMinor ?? 0;
    return [
      { label: this.period() === 'month' && this.month() === this.current ? tr('pages.money.thisMonth') : tr('pages.money.balance'), value: s ? (balance > 0 ? '+' : '') + this.fmt.amount(balance) : '…', art: 'chart' },
      { label: tr('pages.money.expenses'), value: s ? this.fmt.amount(s.spentMinor) : '…', art: 'feed' },
      { label: tr('pages.money.toCollect'), value: s ? this.fmt.amount(due) : '…', art: 'cash' },
      { label: tr('common.cash'), value: cash === null || cash === undefined ? tr('pages.money.toCount') : this.fmt.amount(cash), art: 'safe' },
    ];
  });

  /** Deux barres à la même échelle : la plus grande des deux sommes prend toute la largeur. */
  protected bars(s: MoneySummary) {
    const top = Math.max(s.receivedMinor, s.spentMinor, 1);
    return [
      { label: tr('pages.money.collected'), amount: s.receivedMinor, width: (s.receivedMinor / top) * 100, expense: false },
      { label: tr('pages.money.spent'), amount: s.spentMinor, width: (s.spentMinor / top) * 100, expense: true },
    ];
  }

  protected details(e: Expense): string {
    return [
      this.fmt.day(e.date),
      e.paidBy ? tr('pages.money.paidByName', { name: e.paidBy.name }) : null,
      e.funding === 'CASH' ? tr('pages.money.cashWord') : e.funding === 'PERSONAL' ? tr('pages.money.personalFunds') : tr('pages.money.unknownFunds'),
      e.status === 'PENDING_CONFIRMATION' ? tr('pages.money.toConfirmTag') : e.status === 'CANCELLED' ? tr('pages.money.cancelledTag') : null,
    ].filter(Boolean).join(', ');
  }

  protected turn(by: 1 | -1) {
    this.step.update((s) => Math.min(STEPS.length - 1, Math.max(0, s + by)));
  }

  shift(d: number) {
    if (this.period() === 'day') {
      this.day.update((day) => addDays(day, d));
      return;
    }
    if (this.period() === 'year') {
      this.year.update((year) => Math.max(1, Math.min(year + d, this.currentYear)));
      return;
    }
    const [y, m] = this.month().split('-').map(Number) as [number, number];
    const dt = new Date(Date.UTC(y, m - 1 + d, 1));
    this.month.set(dt.toISOString().slice(0, 7));
  }
}
