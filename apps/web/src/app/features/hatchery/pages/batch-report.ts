import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, PageHeader, RateView, StateView } from '../../../shared/ui';
import { batchQuery, breedsQuery } from '../data-access/hatchery';

/** Maquette « Bilan » : barres Chargés / Fécondés / Éclos, taux, et détail des non éclos. */
@Component({
  selector: 'gg-batch-report',
  imports: [PageHeader, StateView, AuditMeta, RateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Bilan · n° ' + (q.data()?.number ?? '')" />
    <div class="page">
      @if (q.data(); as b) {
        <p class="mb-3 text-[15px] text-text">{{ b.incubatorName }} · {{ breed(b.breedId) }} · {{ fmt.day(b.calendar.loadedOn, { relative: false }) }} → {{ b.closedOn ? fmt.day(b.closedOn, { relative: false }) : 'en cours' }}</p>
        <div class="card">
          @for (bar of bars(); track bar.label) {
            <div class="mb-3 last:mb-0">
              <div class="mb-1 flex justify-between text-[15px]"><span>{{ bar.label }}</span><b class="tnum">{{ bar.value }}</b></div>
              <div class="h-3 overflow-hidden rounded-full bg-tile"><div class="h-full rounded-full" [style.width.%]="b.loaded ? (bar.value / b.loaded) * 100 : 0" [style.background]="bar.color"></div></div>
            </div>
          }
        </div>
        <div class="mt-3 grid grid-cols-2 gap-3">
          <div class="kpi"><span class="kpi-label">Fécondité</span><span class="kpi-value"><gg-rate [rate]="b.fertility" /></span>@if (b.fertility.value !== null) { <span class="text-[13px] text-detail">{{ b.fertility.numerator }} sur {{ b.fertility.denominator }}</span> }</div>
          <div class="kpi"><span class="kpi-label">Éclosion</span><span class="kpi-value"><gg-rate [rate]="b.hatchRate" /></span>@if (b.hatchRate.value !== null) { <span class="text-[13px] text-detail">{{ b.hatchRate.numerator }} sur {{ b.hatchRate.denominator }} fécondés</span> }</div>
        </div>
        <h2 class="section-title">Non éclos</h2>
        <div class="card-flush">
          @for (r of nonHatched(); track r.reason) { <div class="row !min-h-12 text-[15px]"><span class="row-main">{{ 'removal' | label: r.reason }}</span><b class="tnum">{{ r.quantity }}</b></div> }
          @empty { <p class="p-4 text-detail">Aucun</p> }
        </div>
        <gg-audit-meta [meta]="b.meta" verb="Chargé" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class BatchReportPage {
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  private readonly breeds = breedsQuery();
  protected readonly bars = computed(() => {
    const b = this.q.data();
    if (!b) return [];
    const fertile = b.candlings.reduce((a, c) => a + c.fertile, 0);
    return [
      { label: 'Chargés', value: b.loaded, color: 'var(--color-line-strong)' },
      { label: 'Fécondés', value: fertile, color: 'var(--color-text)' },
      { label: 'Éclos', value: b.hatched, color: 'var(--color-action)' },
    ];
  });
  protected readonly nonHatched = computed(() => {
    const b = this.q.data();
    if (!b) return [];
    const m = new Map<string, number>();
    for (const r of [...b.removals, ...b.closeBreakdown]) m.set(r.reason, (m.get(r.reason) ?? 0) + r.quantity);
    return [...m.entries()].map(([reason, quantity]) => ({ reason, quantity })).sort((a, b) => b.quantity - a.quantity);
  });
  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
