import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { EggCollection, EggLot, Meta } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';

type LotDetail = EggLot & { collections: EggCollection[]; movements: Array<{ id: string; date: string; type: string; quantity: number; by: { name: string } }>; meta: Meta };

@Component({
  selector: 'gg-egg-lot',
  imports: [Art, AuditMeta, Icon, LabelPipe, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? tr('pages.eggLot.title')" />
    <div class="page">
      @if (q.data(); as l) {
        <section class="hero">
          <gg-art name="eggs" [size]="76" class="hero-art" />
          <p class="hero-value">{{ l.available }} <small>{{ tr('pages.eggLot.inStock') }}</small></p>
          <p class="hero-sub">{{ tr('pages.eggLot.laidBetween', { date: fmt.day(l.startDate, { relative: false }), date2: fmt.day(l.endDate, { relative: false }) }) }}</p>
        </section>
        <dl class="facts">
          <div><dt>{{ tr('pages.eggLot.collected') }}</dt><dd>{{ l.collected }}</dd></div>
          <div><dt>{{ tr('common.damaged') }}</dt><dd>{{ damaged() }}</dd></div>
          <div><dt>{{ tr('pages.eggLot.usable') }}</dt><dd>{{ l.usable }}</dd></div>
        </dl>
        <h2 class="section-title">{{ tr('pages.eggLot.collections') }}</h2>
        <div class="card-flush">
          @for (c of shownCollections(); track c.id) {
            <div class="row">
              <span class="tile"><gg-art name="egg" [size]="26" /></span>
              <span class="row-main">
                <span class="row-title block">{{ fmt.day(c.date) }}</span>
                <span class="row-sub block">{{ tr('pages.eggLot.collectedBy', { collected: c.collected, damaged: c.damaged ? tr('pages.eggLot.damagedPart', { damaged: c.damaged }) : '', name: c.meta.createdBy.name }) }}</span>
              </span>
              <span class="flex flex-col items-end gap-1">
                @if (c.available > 0) {
                  @if (c.fertility === 'NON_FERTILE') {
                    <span class="badge text-[11px]">{{ tr('pages.eggLot.infertile') }}</span>
                  } @else if (c.freshness === 'EXPIRED') {
                    <span class="badge badge-bad text-[11px]">{{ tr('common.tooOld') }}</span>
                  } @else if (c.freshness === 'SOON') {
                    <span class="badge badge-soon text-[11px]">{{ tr('pages.eggLot.incubateSoon') }}</span>
                  } @else {
                    <span class="badge badge-good text-[11px]">{{ tr('pages.eggLot.hatchable') }}</span>
                  }
                  <span class="text-[12px] text-detail">{{ tr('common.inStock', { available: c.available }) }}</span>
                } @else {
                  <span class="badge text-[11px]">{{ tr('common.empty') }}</span>
                }
              </span>
            </div>
          }
        </div>
        @if (hasMore()) {
          <button class="btn btn-ghost mt-2 w-full" (click)="page.set(page() + 1)">
            {{ tr('pages.eggLot.showMore', { remaining: remaining() }) }}
          </button>
        }
        @if (l.movements.length) {
          <h2 class="section-title">{{ tr('pages.eggLot.exits') }}</h2>
          <div class="card-flush">
            @for (m of l.movements; track m.id) {
              <div class="row"><span class="tile"><gg-icon name="minus" [size]="20" /></span><span class="row-main"><span class="row-title block">{{ 'eggExit' | label: m.type }}</span><span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(m.date), name: m.by.name }) }}</span></span><span class="tnum font-semibold">−{{ m.quantity }}</span></div>
            }
          </div>
        }
        <gg-audit-meta [meta]="l.meta" [verb]="tr('common.open')" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class EggLotPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<LotDetail>(() => ['egg-lot', this.id()], () => `/egg-lots/${this.id()}`);

  private readonly PAGE_SIZE = 20;
  protected readonly page = signal(1);

  protected readonly damaged = computed(() => (this.q.data()?.collections ?? []).reduce((a, c) => a + c.damaged, 0));
  protected readonly sorted = computed(() =>
    [...(this.q.data()?.collections ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1))
  );
  protected readonly shownCollections = computed(() => this.sorted().slice(0, this.page() * this.PAGE_SIZE));
  protected readonly hasMore = computed(() => this.sorted().length > this.page() * this.PAGE_SIZE);
  protected readonly remaining = computed(() => this.sorted().length - this.page() * this.PAGE_SIZE);
}
