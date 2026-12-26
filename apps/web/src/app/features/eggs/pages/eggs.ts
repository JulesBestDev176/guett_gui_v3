import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EggCollection, EggLot, EggStockSummary, LayingDay, RateValue } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Icon, PageHeader, RateView, Segmented, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue; salesMinor: number; birdsSold: number }>;
  capacity: unknown;
  expectedNextMonth: unknown;
}

@Component({
  selector: 'gg-eggs',
  imports: [Art, Icon, PageHeader, Pager, RateView, RouterLink, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.eggs')" backTo="/elevage" />
    <div class="page">
      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (stock.data(); as s) {
        <section class="hero">
          @if (s.expired > 0) { <span class="hero-tag hero-tag-late">{{ tr('pages.eggs.expired', { expired: s.expired }) }}</span> }
          @else if (s.soon > 0) { <span class="hero-tag hero-tag-soon">{{ tr('pages.eggs.soon', { soon: s.soon }) }}</span> }
          <gg-art name="eggs" [size]="76" class="hero-art" />
          <p class="hero-value">{{ fmt.number(s.total) }} <small>{{ tr('common.eggsWord', { count: s.total }) }}</small></p>
          <p class="hero-sub">{{ tr('pages.eggs.split', { hatchable: fmt.number(s.hatchable), table: fmt.number(s.table) }) }}</p>
        </section>
        @if (session.canWrite()) {
          <div class="actions">
            <a routerLink="/oeufs/ponte" class="action"><span class="tile"><gg-icon name="plus" [size]="21" /></span>{{ tr('common.recordLaying') }}</a>
            <a routerLink="/oeufs/sortie" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>{{ tr('common.takeEggsOut') }}</a>
            <a routerLink="/couveuses" class="action"><span class="tile"><gg-icon name="incubator" [size]="21" /></span>{{ tr('pages.eggs.incubate') }}</a>
          </div>
        }
        @if (s.expired > 0 && s.soon > 0) {
          <p class="alert alert-soon mt-3 items-center"><gg-icon name="clock" [size]="20" /><span>{{ tr('pages.eggs.soonHint', { soon: s.soon }) }}</span></p>
        }
      }

      <h2 class="section-title">{{ tr('common.today') }}</h2>
      @if (todayCollections.isPending()) {
        <gg-state kind="loading" />
      } @else if (todayCollections.data()?.length) {
        <div class="card-flush">
          @for (c of todayCollections.data(); track c.id) {
            <div class="row">
              <span class="tile"><gg-art name="egg" [size]="26" /></span>
              <span class="row-main">
                <span class="row-title block">{{ tr('pages.eggs.poolEggs', { collected: c.collected, poolCode: c.poolCode }) }}</span>
                <span class="row-sub block">
                  {{ c.fertility === 'NON_FERTILE' ? tr('pages.eggs.infertile') : tr('pages.eggs.lot', { lotCode: c.lotCode }) }}
                  @if (c.damaged > 0) {{{ tr('pages.eggs.damagedPart', { damaged: c.damaged }) }}}
                </span>
              </span>
              <span class="text-[12px] text-detail">{{ fmt.time(c.meta.createdAt) }}</span>
            </div>
          }
        </div>
      } @else {
        <gg-state [title]="tr('pages.eggs.notYetToday')" icon="egg" />
      }

      <h2 class="section-title">{{ tr('pages.eggs.lots') }}</h2>
      @if (lots.isPending()) {
        <gg-state kind="loading" />
      } @else if (lots.data()?.length) {
        <div class="card-flush">
          @for (l of lots.data(); track l.id) {
            <a [routerLink]="['/oeufs/lots', l.id]" class="row">
              <span class="tile"><gg-art name="egg" [size]="26" /></span>
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }}</span>
              </span>
              @if (l.available > 0) {
                <span class="badge" [class.badge-good]="l.hatchable > 0" [class.badge-bad]="l.hatchable === 0">{{ l.available }} / {{ l.collected }}</span>
              } @else {
                <span class="text-[12px] text-detail">{{ tr('common.empty') }}</span>
              }
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      } @else {
        <gg-state [title]="tr('common.noLot')" icon="egg" />
      }
      <gg-pager [page]="lots.page" [hasNext]="lots.hasNext()" [busy]="lots.isPending()" />

      <h2 class="section-title">{{ tr('pages.eggs.stats') }} <small>{{ layingPeriodLabel() }}</small></h2>
      <div class="mb-3"><gg-segmented [options]="periods" [value]="layingDays()" (valueChange)="layingDays.set($event ?? 14)" [label]="tr('pages.eggs.period')" /></div>

      @if (laying.isPending()) {
        <div class="skeleton h-[180px]"></div>
      } @else if (dailyTotals().length) {
        <div class="grid grid-cols-3 gap-3">
          <div class="kpi">
            <span class="kpi-label">{{ tr('common.total') }}</span>
            <span class="kpi-value">{{ fmt.number(layingTotal()) }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">{{ tr('pages.eggs.average') }}</span>
            <span class="kpi-value">{{ layingAvg() }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">{{ tr('pages.eggs.bestDay') }}</span>
            <span class="kpi-value">{{ layingMax() }}</span>
          </div>
        </div>

        <div class="card mt-3">
          <div class="flex items-end gap-[3px]" style="height: 100px" [attr.aria-label]="tr('pages.eggs.perDay')">
            @for (d of dailyTotals(); track d.date) {
              <div class="group relative flex flex-1 flex-col items-center justify-end" style="height: 100%">
                <div class="w-full rounded-t-[4px] bg-[#93d9ac] transition-all group-hover:bg-deep" [style.height.%]="layingMax() ? (d.total / layingMax()) * 100 : 0" [title]="tr('pages.eggs.dayTotal', { date: d.date, total: d.total })"></div>
              </div>
            }
          </div>
          <div class="mt-2 flex justify-between text-[11px] text-detail">
            <span>{{ dailyTotals()[0]?.label }}</span>
            <span>{{ dailyTotals().at(-1)?.label }}</span>
          </div>
        </div>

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
        <gg-state [title]="tr('pages.eggs.noLaying')" icon="egg" />
      }

      @if (overview.data(); as o) {
        @if (o.byBreed.length) {
          <h2 class="section-title">{{ tr('pages.eggs.incubationRate') }}</h2>
          <div class="grid gap-3">
            @for (b of o.byBreed; track b.breedId) {
              <div class="card">
                @if (o.byBreed.length > 1) { <p class="mb-2 text-[15px] font-semibold">{{ b.name }}</p> }
                <dl class="dl">
                  <dt>{{ tr('common.collectedEggs') }}</dt><dd>{{ fmt.number(b.eggs) }}</dd>
                  <dt>{{ tr('common.fertility') }}</dt><dd><gg-rate [rate]="b.fertility" /></dd>
                  <dt>{{ tr('common.hatching') }}</dt><dd><gg-rate [rate]="b.hatch" /></dd>
                </dl>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class EggsPage {
  protected readonly tr = tr;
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

  protected readonly layingPeriodLabel = computed(() => tr('pages.eggs.lastDays', { layingDays: this.layingDays() }));

  protected readonly dailyTotals = computed(() => {
    const rows = this.laying.data() ?? [];
    const byDate = new Map<string, number>();
    for (const r of rows) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.collected);
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date, total, label: this.fmt.day(date, { relative: false }) }));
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
    return days.length ? this.fmt.number(this.layingTotal() / days.length, 1) : '0';
  });
  protected readonly layingMax = computed(() => Math.max(0, ...this.dailyTotals().map((d) => d.total)));
}
