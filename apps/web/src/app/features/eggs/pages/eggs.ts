import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EggCollection, EggLot, EggStockSummary, LayingDay, RateValue } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, RateView, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue; salesMinor: number; birdsSold: number }>;
  capacity: unknown;
  expectedNextMonth: unknown;
}

@Component({
  selector: 'gg-eggs',
  imports: [Pager, RouterLink, Icon, PageHeader, ProductionNav, RateView, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Oeufs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />

      <!-- Stock actuel -->
      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (stock.data(); as s) {
        <section class="hero mt-1">
          <p class="hero-label">Stock total</p>
          <p class="hero-value mt-1">{{ fmt.number(s.total) }} <span class="text-[15px] font-semibold text-detail">oeufs</span></p>
          <div class="mt-4 grid grid-cols-2 gap-3 border-t border-brand-line pt-3">
            <div>
              <p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-good"></span>Couvables</p>
              <p class="font-display tnum text-[20px] font-bold">{{ fmt.number(s.hatchable) }}</p>
            </div>
            <div class="border-l border-brand-line pl-3">
              <p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-soon"></span>Table / vente</p>
              <p class="font-display tnum text-[20px] font-bold">{{ fmt.number(s.table) }}</p>
            </div>
          </div>
        </section>
        @if (s.soon > 0) {
          <p class="alert alert-soon mt-3 items-center">
            <gg-icon name="clock" [size]="20" /><span>{{ s.soon }} oeufs bientot trop vieux pour couver — chargez-les en priorite.</span>
          </p>
        }
        @if (s.expired > 0) {
          <p class="alert alert-bad mt-2 items-center">
            <gg-icon name="warning" [size]="20" /><span>{{ s.expired }} oeufs perimes pour la couvaison — a sortir ou consommer.</span>
          </p>
        }
      }

      <!-- Statistiques de ponte -->
      <h2 class="section-title">Statistiques de ponte <small>{{ layingPeriodLabel() }}</small></h2>
      <div class="mb-3 flex gap-1.5">
        @for (p of periods; track p.value) {
          <button type="button" class="chip !min-h-[36px] !px-3 !text-[13px]" [attr.aria-pressed]="layingDays() === p.value" (click)="layingDays.set(p.value)">{{ p.label }}</button>
        }
      </div>

      @if (laying.isPending()) {
        <div class="skeleton h-[180px]"></div>
      } @else if (dailyTotals().length) {
        <!-- KPIs ponte -->
        <div class="grid grid-cols-3 gap-2">
          <div class="kpi">
            <span class="kpi-label">Total</span>
            <span class="kpi-value">{{ fmt.number(layingTotal()) }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Moy / jour</span>
            <span class="kpi-value">{{ layingAvg() }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Meilleur jour</span>
            <span class="kpi-value">{{ layingMax() }}</span>
          </div>
        </div>

        <!-- Graphique barres -->
        <div class="card mt-3">
          <div class="flex items-end gap-[3px]" style="height: 100px" aria-label="Ponte par jour">
            @for (d of dailyTotals(); track d.date) {
              <div class="group relative flex flex-1 flex-col items-center justify-end" style="height: 100%">
                <div class="w-full rounded-t-[4px] bg-brand-tint-2 transition-all group-hover:bg-brand" [style.height.%]="layingMax() ? (d.total / layingMax()) * 100 : 0" [title]="d.date + ' : ' + d.total + ' oeufs'"></div>
              </div>
            }
          </div>
          <div class="mt-2 flex justify-between text-[11px] text-detail">
            <span>{{ dailyTotals()[0]?.label }}</span>
            <span>{{ dailyTotals().at(-1)?.label }}</span>
          </div>
        </div>

        <!-- Par race -->
        @if (breedTotals().length > 1) {
          <div class="card-flush mt-3">
            @for (b of breedTotals(); track b.name) {
              <div class="row !min-h-14 text-[15px]">
                <span class="row-main">{{ b.name }}</span>
                <span class="tnum font-semibold">{{ fmt.number(b.total) }}</span>
              </div>
            }
          </div>
        }
      } @else {
        <gg-state title="Pas encore de ponte enregistree" icon="egg" />
      }

      <!-- Taux globaux (depuis bilans) -->
      @if (overview.data(); as o) {
        @if (o.byBreed.length) {
          <h2 class="section-title">Taux d'incubation</h2>
          <div class="grid gap-3">
            @for (b of o.byBreed; track b.breedId) {
              <div class="card">
                @if (o.byBreed.length > 1) { <p class="mb-2 text-[15px] font-semibold">{{ b.name }}</p> }
                <dl class="dl">
                  <dt>Oeufs ramasses</dt><dd>{{ fmt.number(b.eggs) }}</dd>
                  <dt>Fecondite</dt><dd><gg-rate [rate]="b.fertility" /></dd>
                  <dt>Eclosion</dt><dd><gg-rate [rate]="b.hatch" /></dd>
                </dl>
              </div>
            }
          </div>
        }
      }

      <!-- Actions -->
      @if (session.canWrite()) {
        <div class="mt-4 flex gap-2">
          <a routerLink="/oeufs/ponte" class="btn btn-primary !min-h-12 flex-1 !text-[16px]">
            <gg-icon name="plus" [size]="20" [stroke]="2.25" />Saisir la ponte
          </a>
          <a routerLink="/oeufs/sortie" class="btn btn-outline !min-h-12">Sortir</a>
        </div>
      }

      <!-- Ramassages du jour -->
      <h2 class="section-title">Aujourd'hui</h2>
      @if (todayCollections.isPending()) {
        <gg-state kind="loading" />
      } @else if (todayCollections.data()?.length) {
        <div class="card-flush">
          @for (c of todayCollections.data(); track c.id) {
            <div class="row">
              <span class="row-icon text-[13px] font-semibold">{{ c.poolCode }}</span>
              <span class="row-main">
                <span class="row-title block">{{ c.collected }} oeufs</span>
                <span class="row-sub block">
                  {{ c.fertility === 'NON_FERTILE' ? 'Sans coq — a manger' : 'Lot ' + c.lotCode }}
                  @if (c.damaged > 0) {&nbsp;· {{ c.damaged }} abimes}
                </span>
              </span>
              <span class="text-[12px] text-detail">{{ fmt.time(c.meta.createdAt) }}</span>
            </div>
          }
        </div>
      } @else {
        <gg-state title="Pas encore de ponte aujourd'hui" icon="egg" />
      }

      <!-- Lots d'oeufs -->
      <h2 class="section-title">Lots d'oeufs</h2>
      @if (lots.isPending()) {
        <gg-state kind="loading" />
      } @else if (lots.data()?.length) {
        <div class="card-flush">
          @for (l of lots.data(); track l.id) {
            <a [routerLink]="['/oeufs/lots', l.id]" class="row">
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }} · {{ l.collected }} ramasses</span>
              </span>
              @if (l.available > 0) {
                <span class="badge" [class.badge-good]="l.hatchable > 0" [class.badge-bad]="l.hatchable === 0">{{ l.available }} en stock</span>
              } @else {
                <span class="text-[12px] text-detail">epuise</span>
              }
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      } @else {
        <gg-state title="Aucun lot" icon="egg" />
      }
      <gg-pager [page]="lots.page" [hasNext]="lots.hasNext()" [busy]="lots.isPending()" />
    </div>
  `,
})
export class EggsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly stock = query<EggStockSummary>(() => ['eggs', 'stock'], () => '/eggs/stock');
  protected readonly lots = pagedQuery<EggLot>(() => ['egg-lots'], () => '/egg-lots');
  protected readonly todayCollections = query<EggCollection[]>(
    () => ['egg-collections', 'today'],
    () => '/egg-collections',
    () => ({ date: this.fmt.today() }),
  );

  protected readonly periods = [
    { value: 7, label: '7 j' },
    { value: 14, label: '14 j' },
    { value: 30, label: '30 j' },
  ];
  protected readonly layingDays = signal(14);
  protected readonly laying = query<LayingDay[]>(
    () => ['eggs', 'laying', this.layingDays()],
    () => '/eggs/laying',
    () => ({ days: this.layingDays() }),
  );
  protected readonly overview = query<Overview>(
    () => ['reports', 'overview-eggs'],
    () => '/reports/overview',
    () => ({ from: '0001-01-01', to: this.fmt.today() }),
  );

  protected readonly layingPeriodLabel = computed(() => `${this.layingDays()} derniers jours`);

  protected readonly dailyTotals = computed(() => {
    const rows = this.laying.data() ?? [];
    const byDate = new Map<string, number>();
    for (const r of rows) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.collected);
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date, total, label: date.slice(5).replace('-', '/') }));
  });

  protected readonly breedTotals = computed(() => {
    const rows = this.laying.data() ?? [];
    const byBreed = new Map<string, number>();
    for (const r of rows) byBreed.set(r.breedId, (byBreed.get(r.breedId) ?? 0) + r.collected);
    const overview = this.overview.data();
    return [...byBreed.entries()].map(([id, total]) => ({
      name: overview?.byBreed.find((b) => b.breedId === id)?.name ?? id.slice(0, 8),
      total,
    })).sort((a, b) => b.total - a.total);
  });

  protected readonly layingTotal = computed(() => this.dailyTotals().reduce((a, d) => a + d.total, 0));
  protected readonly layingAvg = computed(() => {
    const days = this.dailyTotals();
    return days.length ? (this.layingTotal() / days.length).toFixed(1) : '0';
  });
  protected readonly layingMax = computed(() => Math.max(0, ...this.dailyTotals().map((d) => d.total)));
}
