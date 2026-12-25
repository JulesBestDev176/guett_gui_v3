import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ForecastValue, HistoricalHatch, RateValue } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { ForecastChip, Icon, PageHeader, RateView, Segmented, StateView } from '../../../shared/ui';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue; salesMinor: number; birdsSold: number }>;
  capacity: { kind: 'forecast'; value: { throughputPerDay: number; usableEggsPerDay: number; eggsLostPerDay: number; placesNeeded: number; placesMissing: number; chicksPerMonth: number; chicksPerMonthIfEnough: number }; reliability: string } | null;
  expectedNextMonth: ForecastValue;
}

@Component({
  selector: 'gg-reports',
  imports: [FormsModule, ForecastChip, Icon, PageHeader, RateView, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Bilans" [wide]="true" />
    <div class="page page-wide">
      <gg-segmented [options]="periodOptions" [value]="period()" (valueChange)="period.set($event ?? 'all')" label="Période des bilans" />
      @if (period() === 'year') {
        <div class="mt-2 flex items-center justify-between gap-2">
          <button type="button" class="btn btn-outline !w-auto" aria-label="Année précédente" [disabled]="year() <= 1" (click)="shiftYear(-1)"><gg-icon name="back" [size]="20" /></button>
          <span class="tnum">{{ year() }}</span>
          <button type="button" class="btn btn-outline !w-auto" aria-label="Année suivante" [disabled]="year() >= currentYear" (click)="shiftYear(1)"><gg-icon name="chevron" [size]="20" /></button>
        </div>
      }
      @if (q.data(); as r) {
        <div class="mt-4 grid gap-3 md:grid-cols-2">
          @for (b of r.byBreed; track b.breedId) {
            <section class="card">
              <h2 class="text-[18px] font-semibold">{{ b.name }}</h2>
              <dl class="dl mt-3">
                <dt>Œufs ramassés</dt><dd>{{ fmt.number(b.eggs) }}</dd>
                <dt>Fécondité</dt><dd><gg-rate [rate]="b.fertility" /></dd>
                <dt>Éclosion</dt><dd><gg-rate [rate]="b.hatch" /></dd>
                <dt>Mortalité des lots</dt><dd><gg-rate [rate]="b.mortality" /></dd>
                <dt>Poussins et volailles vendus</dt><dd>{{ fmt.number(b.birdsSold) }}</dd>
                @if (historical.data()) {
                  <dt>Éclosions du relevé historique</dt><dd>{{ fmt.number(historicalCount(b.breedId)) }}</dd>
                }
                <dt>Ventes livrées</dt><dd>{{ fmt.money(b.salesMinor) }}</dd>
              </dl>
            </section>
          }
        </div>
        @if (r.capacity; as c) {
          <h2 class="section-title">Couveuses et ponte <gg-forecast /></h2>
          <div class="card !border-dashed !border-dash">
            <dl class="dl">
              <dt>Œufs à couver par jour</dt><dd>≈ {{ fmt.number(c.value.usableEggsPerDay, 1) }}</dd>
              <dt>Les couveuses en absorbent</dt><dd>≈ {{ fmt.number(c.value.throughputPerDay, 1) }} / jour</dd>
              @if (c.value.eggsLostPerDay > 0.5) { <dt class="!text-soon">Œufs qui ne trouvent pas de place</dt><dd class="text-soon">≈ {{ fmt.number(c.value.eggsLostPerDay, 1) }} / jour</dd><dt>Places qu’il faudrait en tout</dt><dd>{{ c.value.placesNeeded }}</dd><dt>Places à ajouter</dt><dd>{{ c.value.placesMissing }}</dd> }
            </dl>
          </div>
        }
        <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash"><span class="flex-1 text-text">Poussins attendus le mois prochain</span><b class="tnum text-[22px]">≈ {{ r.expectedNextMonth.value }}</b><gg-forecast /></div>
        <p class="hint mt-3 px-1">Un taux s’affiche quand il y a assez de données ; sinon « Pas assez de données », jamais 0 %.</p>
      } @else if (q.isError()) {
        <div class="mt-4"><gg-state kind="error" message="Impossible de charger le bilan."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state></div>
      } @else { <div class="mt-4"><gg-state kind="loading" /></div> }
    </div>
  `,
})
export class ReportsPage {
  protected readonly fmt = inject(Format);
  protected readonly currentYear = Number(this.fmt.today().slice(0, 4));
  protected readonly period = signal<'30' | '90' | 'year' | 'all'>('all');
  protected readonly periodOptions: Array<{ value: '30' | '90' | 'year' | 'all'; label: string }> = [
    { value: '30', label: '30 j' },
    { value: '90', label: '3 mois' },
    { value: 'year', label: 'Année' },
    { value: 'all', label: 'Tout' },
  ];
  protected readonly year = signal(this.currentYear);
  protected readonly selectedYear = computed(() => String(this.year()).padStart(4, '0'));
  protected readonly from = computed(() => this.period() === 'all' ? '0001-01-01'
    : this.period() === 'year' ? `${this.selectedYear()}-01-01`
    : addDays(this.fmt.today(), 1 - Number(this.period())));
  protected readonly to = computed(() => this.period() === 'year' && this.year() < this.currentYear
    ? `${this.selectedYear()}-12-31` : this.fmt.today());
  protected readonly q = query<Overview>(() => ['reports', this.from(), this.to()], () => '/reports/overview', () => ({ from: this.from(), to: this.to() }));
  protected readonly historical = query<HistoricalHatch[]>(() => ['historical-hatches'], () => '/historical-hatches');

  protected shiftYear(delta: number) { this.year.update((year) => year + delta); }

  protected historicalCount(breedId: string): number {
    return (this.historical.data() ?? []).filter((row) => row.breedId === breedId && row.hatchedOn >= this.from() && row.hatchedOn <= this.to())
      .reduce((sum, row) => sum + row.hatched, 0);
  }
}
