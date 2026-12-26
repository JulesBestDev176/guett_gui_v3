import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ForecastValue, HistoricalHatch, RateValue } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, ForecastChip, PageHeader, RateView, StateView, type Option } from '../../../shared/ui';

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
    <gg-page-header title="Bilans" [wide]="true" />
    <div class="page page-wide">
      <gg-chips [options]="periodOptions" [value]="period()" (valueChange)="setPeriod($event ?? 'all')" label="Période des bilans" />
      @if (period() === 'dates') {
        <div class="mt-3 grid grid-cols-2 gap-2.5">
          <gg-date-field label="Du" [compact]="true" [(value)]="start" [max]="end()" />
          <gg-date-field label="Au" [compact]="true" [(value)]="end" [min]="start()" [max]="fmt.today()" />
        </div>
      }
      @if (q.data(); as r) {
        @if (r.byBreed.length > 1) { <div class="mt-3"><gg-chips [options]="breedOptions()" [value]="breed()?.breedId ?? null" (valueChange)="breedId.set($event)" label="Race" /></div> }
        @if (breed(); as b) {
          <section class="card mt-3.5" [attr.aria-label]="b.name">
            @for (x of rates(); track x.label) {
              <div class="mb-3.5 last:mb-0">
                <div class="flex items-baseline justify-between gap-3"><span>{{ x.label }}</span><b class="tnum text-[18px]"><gg-rate [rate]="x.rate" /></b></div>
                @if (x.share !== null) { <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-tile-2" aria-hidden="true"><div class="h-full rounded-full" [class]="x.bad ? 'bg-now' : 'bg-brand'" [style.width.%]="x.share"></div></div><p class="hint mt-1 tnum">{{ x.rate.numerator }} sur {{ x.rate.denominator }}</p> }
              </div>
            }
          </section>
          <dl class="facts">
            <div><dt>Œufs ramassés</dt><dd>{{ fmt.number(b.eggs) }}</dd></div>
            <div><dt>Volailles vendues</dt><dd>{{ fmt.number(b.birdsSold) }}</dd></div>
            <div><dt>Ventes livrées</dt><dd>{{ fmt.money(b.salesMinor) }}</dd></div>
            @if (historical.data() && historicalCount(b.breedId)) { <div><dt>Éclosions d’avant l’application</dt><dd>{{ fmt.number(historicalCount(b.breedId)) }}</dd></div> }
          </dl>
        } @else { <div class="mt-4"><gg-state title="Aucune race" message="Ajoutez une race pour voir ses résultats." icon="hen" /></div> }

        <h2 class="section-title">Le mois prochain</h2>
        <div class="card-flush !border-dashed !border-dash"><div class="row">
          <span class="tile"><gg-art name="chick" [size]="30" /></span>
          <span class="row-main"><span class="row-title block">≈ {{ fmt.number(r.expectedNextMonth.value) }} poussins</span><span class="row-sub block">D’après vos chargements</span></span><gg-forecast />
        </div></div>
        @if (r.capacity) {
          <h2 class="section-title">Couveuses et ponte</h2>
          <div class="card-flush !border-dashed !border-dash">
            @for (x of capacity(); track x.label) {
              <div class="row"><span class="tile"><gg-art [name]="x.art" [size]="30" /></span><span class="row-main"><span class="row-title block">{{ x.label }}</span><span class="row-sub block">{{ x.sub }}</span><gg-forecast class="mt-1 inline-block" /></span><b class="tnum text-[18px]">≈ {{ x.value }}</b></div>
            }
          </div>
        }
        <p class="hint mt-3 px-1">Un taux s’affiche quand il y a assez de données.</p>
      } @else if (q.isError()) {
        <div class="mt-4"><gg-state kind="error" message="Impossible de charger le bilan."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state></div>
      } @else { <div class="mt-4"><gg-state kind="loading" /></div> }
    </div>
  `,
})
export class ReportsPage {
  protected readonly fmt = inject(Format);
  protected readonly period = signal<Period>('all');
  protected readonly periodOptions: Option<Period>[] = [
    { value: '30', label: '30 jours' },
    { value: '90', label: '3 mois' },
    { value: 'year', label: this.fmt.today().slice(0, 4) },
    { value: 'all', label: 'Tout' },
    { value: 'dates', label: 'Dates' },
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
    return [row('Œufs fécondés', b.fertility), row('Éclosion', b.hatch), row('Mortalité des lots', b.mortality, true)];
  });
  protected readonly capacity = computed(() => {
    const c = this.q.data()?.capacity?.value;
    if (!c) return [];
    const n = (v: number) => this.fmt.number(v, 1);
    return [
      { label: 'Œufs à couver', sub: 'Pondus chaque jour', value: n(c.usableEggsPerDay), art: 'egg' as const },
      { label: 'Œufs acceptés', sub: 'Par les couveuses, chaque jour', value: n(c.throughputPerDay), art: 'incubator' as const },
      ...(c.eggsLostPerDay > 0.5 ? [
        { label: 'Œufs sans place', sub: 'Chaque jour', value: n(c.eggsLostPerDay), art: 'egg-brown' as const },
        { label: 'Places qui manquent', sub: `Il en faudrait ${this.fmt.number(c.placesNeeded)} en tout`, value: this.fmt.number(c.placesMissing), art: 'incubator' as const },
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
