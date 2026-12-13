import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ForecastValue, RateValue } from '@guettgui/contracts';
import { addDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { ForecastChip, PageHeader, RateView, Segmented, StateView } from '../../../shared/ui';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue; salesMinor: number }>;
  capacity: { kind: 'forecast'; value: { throughputPerDay: number; usableEggsPerDay: number; eggsLostPerDay: number; placesNeeded: number; chicksPerMonth: number; chicksPerMonthIfEnough: number }; reliability: string } | null;
  expectedNextMonth: ForecastValue;
}

@Component({
  selector: 'gg-reports',
  imports: [ForecastChip, PageHeader, RateView, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Bilans" [wide]="true" />
    <div class="page page-wide">
      <gg-segmented [options]="[{ value: 30, label: '30 jours' }, { value: 90, label: '3 mois' }, { value: 365, label: '1 an' }]" [(value)]="days" label="Période" />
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
                <dt>Ventes livrées</dt><dd>{{ fmt.money(b.salesMinor) }}</dd>
              </dl>
            </section>
          }
        </div>
        @if (r.capacity; as c) {
          <h2 class="section-title">Couveuses et ponte <gg-forecast /></h2>
          <div class="card !border-dashed !border-dash">
            <dl class="dl">
              <dt>Œufs à couver par jour</dt><dd>≈ {{ c.value.usableEggsPerDay.toFixed(1) }}</dd>
              <dt>Les couveuses en absorbent</dt><dd>≈ {{ c.value.throughputPerDay.toFixed(1) }} / jour</dd>
              @if (c.value.eggsLostPerDay > 0.5) { <dt class="!text-soon">Œufs qui ne trouvent pas de place</dt><dd class="text-soon">≈ {{ c.value.eggsLostPerDay.toFixed(1) }} / jour</dd><dt>Places qu’il faudrait</dt><dd>{{ c.value.placesNeeded }}</dd> }
            </dl>
          </div>
        }
        <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash"><span class="flex-1 text-text">Poussins attendus le mois prochain</span><b class="tnum text-[22px]">≈ {{ r.expectedNextMonth.value }}</b><gg-forecast /></div>
        <p class="hint mt-3 px-1">Un taux s’affiche quand il y a assez de données ; sinon « Pas assez de données », jamais 0 %.</p>
      } @else { <div class="mt-4"><gg-state kind="loading" /></div> }
    </div>
  `,
})
export class ReportsPage {
  protected readonly fmt = inject(Format);
  protected readonly days = signal<number | null>(90);
  protected readonly from = computed(() => addDays(this.fmt.today(), -(this.days() ?? 90)));
  protected readonly q = query<Overview>(() => ['reports', this.from()], () => '/reports/overview', () => ({ from: this.from() }));
}
