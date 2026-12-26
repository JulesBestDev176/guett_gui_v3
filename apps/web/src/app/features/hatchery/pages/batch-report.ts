import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, Icon, PageHeader, RateView, StateView } from '../../../shared/ui';
import { batchQuery, breedsQuery } from '../data-access/hatchery';

/** Maquette « Bilan » : barres Chargés / Fécondés / Éclos, taux, et détail des non éclos. */
@Component({
  selector: 'gg-batch-report',
  imports: [Art, AuditMeta, Icon, LabelPipe, PageHeader, RateView, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.batchReport.title', { n: (q.data()?.number ?? '') })" />
    <div class="page">
      @if (q.data(); as b) {
        <section class="hero">
          <gg-art name="chicks" [size]="72" class="hero-art" />
          <p class="hero-value">{{ alive() }} <small>{{ tr('common.chicksWord', { count: alive() }) }}</small></p>
          <p class="hero-sub">{{ tr('pages.batchReport.loadedOn', { breedId: breed(b.breedId), loaded: b.loaded, date: fmt.day(b.calendar.loadedOn, { relative: false }) }) }}</p>
        </section>
        <div class="card mt-3 flex flex-col gap-4">
          @for (r of rates(); track r.label) {
            <div>
              <div class="flex items-baseline justify-between"><span>{{ r.label }}</span><b class="text-[18px]"><gg-rate [rate]="r.rate" /></b></div>
              @if (r.rate.value !== null) {
                <div class="gauge mt-1.5"><span [style.width.%]="r.rate.value * 100"></span></div>
                <p class="mt-1 text-[13.5px] text-text">{{ tr('common.outOf', { numerator: r.rate.numerator, denominator: r.rate.denominator }) }}</p>
              }
            </div>
          }
        </div>
        <h2 class="section-title">{{ tr('pages.batchReport.unhatched') }}</h2>
        @if (nonHatched().length) {
          <div class="card-flush">
            @for (r of nonHatched(); track r.reason) { <div class="row"><span class="tile"><gg-icon name="eggDead" [size]="21" /></span><span class="row-main row-title">{{ 'removal' | label: r.reason }}</span><b class="tnum">{{ r.quantity }}</b></div> }
          </div>
        } @else { <p class="px-1 text-text">{{ tr('common.noneCount') }}</p> }
        <gg-audit-meta [meta]="b.meta" [verb]="tr('common.loaded')" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class BatchReportPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  private readonly breeds = breedsQuery();
  protected readonly alive = computed(() => (this.q.data()?.hatches ?? []).reduce((a, h) => a + h.alive + h.weak, 0));
  protected readonly rates = computed(() => {
    const b = this.q.data();
    return b ? [{ label: tr('common.fertile'), rate: b.fertility }, { label: tr('common.hatching'), rate: b.status !== 'CLOSED' && !b.hatched ? { ...b.hatchRate, value: null } : b.hatchRate }] : [];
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
