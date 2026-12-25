import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { addDays } from '@guettgui/domain';
import { RouterLink } from '@angular/router';
import type { Expense, MoneySummary } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Avatar, Icon, PageHeader, Segmented, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-money',
  imports: [Pager, RouterLink, Avatar, Icon, PageHeader, Segmented, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Argent" [main]="true">
      <div hero class="mt-4 min-h-[150px]">
        @if (q.data(); as s) {
          <p class="font-display tnum text-[46px] font-bold leading-none">{{ fmt.money(s.balanceMinor) }}</p>
          <p class="mt-1.5 text-[15px] text-[#cfe3d5]">{{ s.balanceMinor < 0 ? 'dépensé de plus qu’encaissé' : 'encaissé de plus que dépensé' }}</p>
          <dl class="mt-4 grid gap-3">
            @for (b of bars(s); track b.label) {
              <div>
                <div class="flex justify-between text-[16px]"><dt>{{ b.label }}</dt><dd class="tnum font-bold">{{ fmt.money(b.amount) }}</dd></div>
                <div class="mt-1 h-2.5 rounded-full" [class]="b.tone" [style.width.%]="b.width" aria-hidden="true"></div>
              </div>
            }
          </dl>
        }
      </div>
    </gg-page-header>
    <div class="page">
      <gg-segmented [options]="periodOptions" [(value)]="period" label="Période du bilan" />
      @if (period() !== 'all') {
      <div class="mt-3 flex items-center justify-between">
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white" [attr.aria-label]="period() === 'year' ? 'Année précédente' : period() === 'day' ? 'Jour précédent' : 'Mois précédent'" (click)="shift(-1)"><gg-icon name="back" [size]="20" /></button>
        <span class="chip on !min-h-10 capitalize">{{ period() === 'year' ? year() : period() === 'day' ? fmt.day(day(), { relative: false }) : monthLabel() }}</span>
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white disabled:opacity-40" [attr.aria-label]="period() === 'year' ? 'Année suivante' : period() === 'day' ? 'Jour suivant' : 'Mois suivant'" [disabled]="period() === 'year' ? year() >= currentYear : period() === 'day' ? day() >= fmt.today() : month() >= current" (click)="shift(1)"><gg-icon name="chevron" [size]="20" /></button>
      </div>
      }
      @if (q.data(); as s) {
        @if (session.canWrite()) { <div class="mt-3 grid grid-cols-2 gap-3"><a routerLink="/ventes/commandes/nouvelle" class="btn btn-soft"><gg-icon name="plus" [size]="20" [stroke]="2.25" />Commande</a><a routerLink="/argent/depense" class="btn btn-outline"><gg-icon name="minus" [size]="20" [stroke]="2.25" />Dépense</a></div> }

        <nav class="mt-3 grid grid-cols-2 gap-3" aria-label="Caisse et bilans">
          <a routerLink="/argent/caisse" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="cash" [size]="23" /></span>Caisse</a>
          <a routerLink="/bilans" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="chart" [size]="23" /></span>Bilans</a>
        </nav>

        @if (s.pendingRecurring.length) {
          <h2 class="section-title">À confirmer</h2>
          <div class="card-flush">
            @for (e of s.pendingRecurring; track e.id) {
              <div class="row">
                <span class="row-main"><span class="row-title block">{{ e.description }}</span><span class="row-sub block">{{ fmt.money(e.amountMinor) }} · {{ fmt.day(e.date) }}</span></span>
                @if (session.canWrite()) {
                  <button class="btn btn-ghost" (click)="confirm.mutate({ id: e.id, skip: true })">Pas ce mois</button>
                  <button class="btn btn-outline !min-h-11" (click)="confirm.mutate({ id: e.id, skip: false })">Payé</button>
                }
              </div>
            }
          </div>
        }

        @if (s.receivables.length) {
          <h2 class="section-title">À encaisser</h2>
          <div class="card-flush">
            @for (r of s.receivables; track r.customerId) {
              <a [routerLink]="['/clients', r.customerId]" class="row"><gg-avatar [name]="r.name" /><span class="row-main row-title">{{ r.name }}</span><b class="tnum text-soon">{{ fmt.money(r.amountMinor) }}</b></a>
            }
          </div>
        }

        @if (s.byMember.length) {
          <h2 class="section-title">Par associé</h2>
          <div class="card-flush">
            @for (m of s.byMember; track m.member.id) {
              <div class="row"><gg-avatar [name]="m.member.name" /><span class="row-main row-title">{{ m.member.name }}</span>
                <span class="text-right text-[14px]"><span class="block text-good">+ {{ fmt.money(m.receivedMinor) }} reçus</span><span class="block text-text">− {{ fmt.money(m.paidMinor) }} payés</span></span></div>
            }
          </div>
        }

        @if (s.byCategory.length) {
          <h2 class="section-title">Où va l’argent <small>{{ fmt.money(s.spentMinor) }}</small></h2>
          <div class="card">
            @for (c of s.byCategory; track c.category) {
              <div class="mb-3 last:mb-0">
                <div class="mb-1 flex justify-between text-[15px]"><span>{{ 'expense' | label: c.category }}</span><b class="tnum">{{ fmt.money(c.amountMinor) }}</b></div>
                <div class="gauge gauge-expense"><span [style.width.%]="s.spentMinor ? (c.amountMinor / s.spentMinor) * 100 : 0"></span></div>
              </div>
            }
          </div>
        }

        <h2 class="section-title">Dépenses</h2>
        <div class="card-flush">
          @for (e of expenses.data(); track e.id) {
            <div class="row !min-h-14" [class.opacity-50]="e.status === 'CANCELLED'">
              <span class="row-main"><span class="row-title block">{{ e.description ?? ('expense' | label: e.category) }}</span><span class="row-sub block">{{ fmt.day(e.date) }} · {{ 'expense' | label: e.category }}{{ e.paidBy ? ' · payé par ' + e.paidBy.name : '' }} · {{ e.funding === 'CASH' ? 'Caisse' : e.funding === 'PERSONAL' ? 'Fonds personnels' : 'Origine non renseignée' }}{{ e.status === 'CANCELLED' ? ' · annulée' : e.status === 'PENDING_CONFIRMATION' ? ' · à confirmer' : '' }}</span></span>
              <b class="tnum">{{ fmt.money(e.amountMinor) }}</b>
            </div>
          } @empty { <p class="p-4 text-detail">Aucune dépense pour cette période</p> }
        </div>
      } @else { <div class="mt-4"><gg-state kind="loading" /></div> }
      <gg-pager [page]="expenses.page" [hasNext]="expenses.hasNext()" [busy]="expenses.isPending()" />
    </div>
  `,
})
export class MoneyPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly current = this.fmt.today().slice(0, 7);
  protected readonly month = signal(this.current);
  protected readonly day = signal(this.fmt.today());
  protected readonly currentYear = Number(this.current.slice(0, 4));
  protected readonly year = signal(this.currentYear);
  protected readonly period = signal<string | null>('month');
  protected readonly periodOptions = [
    { value: 'day', label: 'Jour' },
    { value: 'month', label: 'Mois' },
    { value: 'year', label: 'Année' },
    { value: 'all', label: 'Tout' },
  ];
  protected readonly periodKey = computed(() => this.period() === 'all' ? 'all'
    : this.period() === 'year' ? String(this.year()).padStart(4, '0') : this.period() === 'day' ? this.day() : this.month());
  protected readonly q = query<MoneySummary>(() => ['money', this.periodKey()], () => '/money/summary', () => ({ month: this.periodKey() }));
  protected readonly expenses = pagedQuery<Expense>(() => ['expenses', this.periodKey()], () => '/expenses', () => ({ month: this.periodKey() }));
  protected readonly monthLabel = computed(() => new Intl.DateTimeFormat(this.fmt.locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${this.month()}-15T12:00:00Z`)));
  protected readonly confirm = command((api, x: { id: string; skip: boolean }) => api.post(`/expenses/${x.id}/confirm`, { skip: x.skip }), { success: (_o, x) => (x.skip ? 'Ignorée pour ce mois' : 'Dépense confirmée') });

  /** Deux barres à la même échelle : la plus grande des deux sommes prend toute la largeur. */
  bars(s: MoneySummary) {
    const top = Math.max(s.receivedMinor, s.spentMinor, 1);
    return [
      { label: 'Encaissé', amount: s.receivedMinor, width: (s.receivedMinor / top) * 100, tone: 'bg-[#8fe0a6]' },
      { label: 'Dépensé', amount: s.spentMinor, width: (s.spentMinor / top) * 100, tone: 'bg-now' },
    ];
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
