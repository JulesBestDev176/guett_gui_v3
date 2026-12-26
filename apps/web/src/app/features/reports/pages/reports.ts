import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ForecastValue, HistoricalHatch, RateValue } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, ForecastChip, PageHeader, RateView, StateView, type Option } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue; salesMinor: number; birdsSold: number }>;
  capacity: { kind: 'forecast'; value: { throughputPerDay: number; usableEggsPerDay: number; eggsLostPerDay: number; placesNeeded: number; placesMissing: number; chicksPerMonth: number; chicksPerMonthIfEnough: number }; reliability: string } | null;
  expectedNextMonth: ForecastValue;
}

type Period = '30' | '90' | 'year' | 'all' | 'dates';

@Component({
  selector: 'gg-reports',
  imports: [Art, Chips, DateField, ForecastChip, PageHeader, RateView, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.reports')" [wide]="true" />
    <div class="page page-wide">
      <gg-chips [options]="periodOptions" [value]="period()" (valueChange)="setPeriod($event ?? 'all')" [label]="tr('pages.reports.period')" />
      @if (period() === 'dates') {
        <div class="mt-3 grid grid-cols-2 gap-2.5">
          <gg-date-field [label]="tr('pages.reports.from')" [compact]="true" [(value)]="start" [max]="end()" />
          <gg-date-field [label]="tr('pages.reports.to')" [compact]="true" [(value)]="end" [min]="start()" [max]="fmt.today()" />
        </div>
      }
      @if (q.data(); as r) {
        @if (r.byBreed.length > 1) { <div class="mt-3"><gg-chips [options]="breedOptions()" [value]="breed()?.breedId ?? null" (valueChange)="breedId.set($event)" [label]="tr('common.breed')" /></div> }
        @if (breed(); as b) {
          <section class="card mt-3.5" [attr.aria-label]="b.name">
            @for (x of rates(); track x.label) {
              <div class="mb-3.5 last:mb-0">
                <div class="flex items-baseline justify-between gap-3"><span>{{ x.label }}</span><b class="tnum text-[18px]"><gg-rate [rate]="x.rate" /></b></div>
                @if (x.share !== null) { <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-tile-2" aria-hidden="true"><div class="h-full rounded-full" [class]="x.bad ? 'bg-now' : 'bg-brand'" [style.width.%]="x.share"></div></div><p class="hint mt-1 tnum">{{ tr('common.outOf', { numerator: x.rate.numerator, denominator: x.rate.denominator }) }}</p> }
              </div>
            }
          </section>
          <dl class="facts">
            <div><dt>{{ tr('common.collectedEggs') }}</dt><dd>{{ fmt.number(b.eggs) }}</dd></div>
            <div><dt>{{ tr('pages.reports.soldBirds') }}</dt><dd>{{ fmt.number(b.birdsSold) }}</dd></div>
            <div><dt>{{ tr('pages.reports.deliveredSales') }}</dt><dd>{{ fmt.money(b.salesMinor) }}</dd></div>
            @if (historical.data() && historicalCount(b.breedId)) { <div><dt>{{ tr('pages.reports.before') }}</dt><dd>{{ fmt.number(historicalCount(b.breedId)) }}</dd></div> }
          </dl>
        } @else { <div class="mt-4"><gg-state [title]="tr('common.noBreed')" [message]="tr('pages.reports.noBreedHint')" icon="hen" /></div> }

        <h2 class="section-title">{{ tr('pages.reports.nextMonth') }}</h2>
        <div class="card-flush !border-dashed !border-dash"><div class="row">
          <span class="tile"><gg-art name="chick" [size]="30" /></span>
          <span class="row-main"><span class="row-title block">{{ tr('pages.reports.expected', { expectedNextMonth: fmt.number(r.expectedNextMonth.value) }) }}</span><span class="row-sub block">{{ tr('pages.reports.fromBatches') }}</span></span><gg-forecast />
        </div></div>
        @if (r.capacity) {
          <h2 class="section-title">{{ tr('pages.reports.capacity') }}</h2>
          <div class="card-flush !border-dashed !border-dash">
            @for (x of capacity(); track x.label) {
              <div class="row"><span class="tile"><gg-art [name]="x.art" [size]="30" /></span><span class="row-main"><span class="row-title block">{{ x.label }}</span><span class="row-sub block">{{ x.sub }}</span><gg-forecast class="mt-1 inline-block" /></span><b class="tnum text-[18px]">≈ {{ x.value }}</b></div>
            }
          </div>
        }
        <p class="hint mt-3 px-1">{{ tr('pages.reports.rateHint') }}</p>
      } @else if (q.isError()) {
        <div class="mt-4"><gg-state kind="error" [message]="tr('pages.reports.error')"><button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button></gg-state></div>
      } @else { <div class="mt-4"><gg-state kind="loading" /></div> }
    </div>
  `,
})
export class ReportsPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly period = signal<Period>('all');
  protected readonly periodOptions: Option<Period>[] = [
    { value: '30', label: tr('pages.reports.days30') },
    { value: '90', label: tr('pages.reports.months3') },
    { value: 'year', label: this.fmt.today().slice(0, 4) },
    { value: 'all', label: tr('common.everything') },
    { value: 'dates', label: tr('pages.reports.dates') },
  ];
  protected readonly start = signal<string>(`${this.fmt.today().slice(0, 7)}-01`);
  protected readonly end = signal<string>(this.fmt.today());
  protected readonly from = computed(() => {
    const p = this.period();
    if (p === 'dates') return this.start();
    return p === 'all' ? '0001-01-01' : p === 'year' ? `${this.fmt.today().slice(0, 4)}-01-01` : addDays(this.fmt.today(), 1 - Number(p));
  });
  protected readonly to = computed(() => (this.period() === 'dates' ? this.end() : this.fmt.today()));
  protected readonly q = query<Overview>(() => ['reports', this.from(), this.to()], () => '/reports/overview', () => ({ from: this.from(), to: this.to() }));
  protected readonly historical = query<HistoricalHatch[]>(() => ['historical-hatches'], () => '/historical-hatches');

  protected readonly breedId = signal<string | null>(null);
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.q.data()?.byBreed ?? []).map((b) => ({ value: b.breedId, label: b.name })));
  protected readonly breed = computed(() => { const list = this.q.data()?.byBreed ?? []; return list.find((b) => b.breedId === this.breedId()) ?? list[0]; });
  protected readonly rates = computed(() => {
    const b = this.breed();
    if (!b) return [];
    const row = (label: string, rate: RateValue, bad = false) => ({ label, rate, bad, share: rate.value === null ? null : Math.min(100, rate.value * 100) });
    return [row(tr('common.fertile'), b.fertility), row(tr('common.hatching'), b.hatch), row(tr('pages.reports.lotMortality'), b.mortality, true)];
  });
  protected readonly capacity = computed(() => {
    const c = this.q.data()?.capacity?.value;
    if (!c) return [];
    const n = (v: number) => this.fmt.number(v, 1);
    return [
      { label: tr('common.hatchingEggs'), sub: tr('pages.reports.laidDaily'), value: n(c.usableEggsPerDay), art: 'egg' as const },
      { label: tr('pages.reports.acceptedEggs'), sub: tr('pages.reports.acceptedHint'), value: n(c.throughputPerDay), art: 'incubator' as const },
      ...(c.eggsLostPerDay > 0.5 ? [
        { label: tr('pages.reports.eggsLost'), sub: tr('pages.reports.daily'), value: n(c.eggsLostPerDay), art: 'egg-brown' as const },
        { label: tr('pages.reports.missing'), sub: tr('pages.reports.needed', { placesNeeded: this.fmt.number(c.placesNeeded) }), value: this.fmt.number(c.placesMissing), art: 'incubator' as const },
      ] : []),
    ];
  });

  protected setPeriod(period: Period) {
    // « Dates » part de la période affichée, pour l'ajuster au lieu de repartir de zéro.
    if (period === 'dates' && this.period() !== 'dates' && this.period() !== 'all') this.start.set(this.from());
    this.period.set(period);
  }

  protected historicalCount(breedId: string): number {
    return (this.historical.data() ?? []).filter((row) => row.breedId === breedId && row.hatchedOn >= this.from() && row.hatchedOn <= this.to())
      .reduce((sum, row) => sum + row.hatched, 0);
  }
}
