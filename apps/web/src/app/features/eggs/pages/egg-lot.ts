import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { EggCollection, EggLot, Meta } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';

type LotDetail = EggLot & { collections: EggCollection[]; movements: Array<{ id: string; date: string; type: string; quantity: number; by: { name: string } }>; meta: Meta };

@Component({
  selector: 'gg-egg-lot',
  imports: [PageHeader, StateView, AuditMeta, Icon, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? 'Lot d’œufs'" />
    <div class="page">
      @if (q.data(); as l) {
        <section class="hero">
          <p class="text-[13px] font-medium text-detail">{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }}</p>
          <div class="mt-2 grid grid-cols-3 gap-3">
            <div><p class="font-display tnum text-[24px] font-extrabold">{{ l.collected }}</p><p class="text-[13px] text-detail">Ramassés</p></div>
            <div class="border-l border-brand-line pl-3"><p class="font-display tnum text-[24px] font-extrabold">{{ l.usable }}</p><p class="text-[13px] text-detail">Utilisables</p></div>
            <div class="border-l border-brand-line pl-3"><p class="font-display tnum text-[24px] font-extrabold" [class.text-good]="l.available > 0">{{ l.available }}</p><p class="text-[13px] text-detail">En stock</p></div>
          </div>
        </section>
        <h2 class="section-title">Collectes</h2>
        <div class="card-flush">
          @for (c of shownCollections(); track c.id) {
            <div class="row !min-h-14">
              <span class="row-main">
                <span class="row-title block">{{ fmt.day(c.date, { relative: false }) }} · {{ c.poolCode }} · <span class="tnum">J{{ c.ageDays }}</span></span>
                <span class="row-sub block">{{ c.collected }} ramassés{{ c.damaged ? ' · ' + c.damaged + ' abîmés' : '' }} · {{ c.meta.createdBy.name }}</span>
              </span>
              <span class="flex flex-col items-end gap-1">
                @if (c.available > 0) {
                  @if (c.fertility === 'NON_FERTILE') {
                    <span class="badge text-[11px]">Non fertile</span>
                  } @else if (c.freshness === 'EXPIRED') {
                    <span class="badge badge-bad text-[11px]">Non fécond</span>
                  } @else if (c.freshness === 'SOON') {
                    <span class="badge badge-soon text-[11px]">Bientôt non fécond</span>
                  } @else {
                    <span class="badge badge-good text-[11px]">Couvable</span>
                  }
                  <span class="text-[12px] text-detail">{{ c.available }} en stock</span>
                } @else {
                  <span class="badge text-[11px]">Épuisé</span>
                }
              </span>
            </div>
          }
        </div>
        @if (hasMore()) {
          <button class="btn btn-ghost mt-2 w-full" (click)="page.set(page() + 1)">
            Voir plus ({{ remaining() }} restantes)
          </button>
        }
        @if (l.movements.length) {
          <h2 class="section-title">Sorties</h2>
          <div class="card-flush">
            @for (m of l.movements; track m.id) {
              <div class="row !min-h-14"><span class="row-main"><span class="row-title block">{{ 'eggExit' | label: m.type }}</span><span class="row-sub block">{{ fmt.day(m.date) }} · par {{ m.by.name }}</span></span><span class="tnum font-semibold">−{{ m.quantity }}</span></div>
            }
          </div>
        }
        <gg-audit-meta [meta]="l.meta" verb="Ouvert" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class EggLotPage {
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<LotDetail>(() => ['egg-lot', this.id()], () => `/egg-lots/${this.id()}`);

  private readonly PAGE_SIZE = 20;
  protected readonly page = signal(1);

  protected readonly sorted = computed(() =>
    [...(this.q.data()?.collections ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1))
  );
  protected readonly shownCollections = computed(() => this.sorted().slice(0, this.page() * this.PAGE_SIZE));
  protected readonly hasMore = computed(() => this.sorted().length > this.page() * this.PAGE_SIZE);
  protected readonly remaining = computed(() => this.sorted().length - this.page() * this.PAGE_SIZE);
}
