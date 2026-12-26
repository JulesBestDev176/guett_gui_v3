import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ForecastValue, Incubator, RateValue } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { query } from '../../../core/api/queries';
import { Art, ForecastChip, Icon, PageHeader, RateView, StateView } from '../../../shared/ui';
import { eventLabel, incubatorsQuery } from '../data-access/hatchery';
import { tr } from '../../../core/i18n/i18n';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue }>;
  capacity: { kind: 'forecast'; value: { throughputPerDay: number; usableEggsPerDay: number; eggsLostPerDay: number; placesNeeded: number; placesMissing: number; chicksPerMonth: number }; reliability: string } | null;
  expectedNextMonth: ForecastValue;
}

@Component({
  selector: 'gg-incubators',
  imports: [Art, ForecastChip, Icon, PageHeader, RateView, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.incubators')" backTo="/elevage" />
    <div class="page">
      @if (q.data()?.length) {
        <section class="hero mb-3">
          <gg-art name="incubator" [size]="86" class="hero-art" />
          <p class="hero-value">{{ fmt.number(totalFree()) }} <small>{{ tr('pages.incubators.freePlaces', { count: totalFree() }) }}</small></p>
          <p class="hero-sub">{{ tr('pages.incubators.occupied', { totalOccupied: fmt.number(totalOccupied()), totalCapacity: fmt.number(totalCapacity()) }) }}</p>
        </section>
      }

      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) {
        <gg-state [title]="tr('pages.incubators.none')" [message]="tr('pages.incubators.noneHint')" icon="incubator"><a routerLink="/parametres/couveuses" class="btn btn-outline mt-2">{{ tr('pages.incubators.addOne') }}</a></gg-state>
      } @else {
        <div class="flex flex-col gap-3">
          @for (i of q.data(); track i.id) {
            <article class="card">
              <a [routerLink]="['/couveuses', i.id]" class="flex items-start gap-3">
                <div class="flex-1">
                  <h2 class="text-[18px] font-bold">{{ i.name }}</h2>
                  <p class="mt-0.5 flex items-center gap-1.5 text-[14px] text-text"><gg-icon [name]="i.type === 'MANUAL' ? 'hand' : 'bolt'" [size]="16" />{{ i.type === 'MANUAL' ? tr('common.manual') : tr('common.automatic') }}@if (i.status !== 'ACTIVE') { · <span class="text-soon">{{ tr('pages.incubators.inMaintenance') }}</span> }</p>
                </div>
                <p class="text-end"><span class="tnum text-[22px] font-semibold">{{ i.free }}</span> <span class="ms-1 text-[15px] text-text">{{ tr('common.freeOf', { capacity: i.capacity }) }}</span></p>
              </a>
              <div class="gauge mt-3" [class.gauge-soon]="i.free > 0 && i.free <= 5" [class.gauge-bad]="i.free === 0" role="meter" [attr.aria-valuenow]="i.occupied" aria-valuemin="0" [attr.aria-valuemax]="i.capacity" [attr.aria-label]="tr('pages.incubators.gauge', { occupied: i.occupied, capacity: i.capacity })">
                <span [style.width.%]="(i.occupied / i.capacity) * 100"></span>
              </div>

              @if (i.turningToday.length) {
                <div class="mt-4 flex items-center gap-2">
                  <span class="me-1 text-[14px] text-text">{{ tr('pages.incubators.turn') }}</span>
                  @for (t of i.turningToday; track t.time) {
                    @if (t.done) {
                      <span class="flex size-11 flex-col items-center justify-center rounded-full bg-good-tint text-good" [title]="tr('pages.incubators.doneBy', { name: t.doneBy?.name })"><gg-icon name="check" [size]="16" [stroke]="2.5" /><span class="text-[10px] font-semibold leading-none">{{ tr('pages.incubators.hour', { time: t.time.slice(0, 2) }) }}</span></span>
                    } @else {
                      <button type="button" class="flex size-11 items-center justify-center rounded-full border-[1.5px] border-dashed border-dash text-[13px] font-semibold text-ink-2 disabled:opacity-50" [disabled]="!session.canWrite()"
                        [attr.aria-label]="tr('common.markTurn', { time: t.time })" (click)="turn(i, t.time)">{{ tr('pages.incubators.hour', { time: t.time.slice(0, 2) }) }}</button>
                    }
                  }
                </div>
              }

              <div class="mt-4 flex items-center gap-3 border-t border-line pt-3">
                @if (i.nextEvent; as e) {
                  <a [routerLink]="['/chargements', e.batchId]" class="flex flex-1 items-center gap-2 text-[15px]" [class.text-soon]="e.isToday" [class.text-bad]="e.isLate" [class.font-semibold]="e.isToday || e.isLate">
                    <gg-icon [name]="e.kind === 'CANDLING' ? 'candle' : e.kind === 'HATCH' ? 'eggCracked' : e.kind === 'TRANSFER' ? 'chick' : 'flag'" [size]="20" />
                    {{ tr('pages.incubators.eventLine', { kind: label(e.kind), n: '\u00b0', batchNumber: e.batchNumber, date: e.isLate ? tr('common.late') : fmt.day(e.date) }) }}
                  </a>
                } @else { <span class="flex-1 text-[15px] text-detail">{{ tr('pages.incubators.empty') }}</span> }
                @if (session.canWrite() && i.status === 'ACTIVE' && i.free > 0) {
                  <a [routerLink]="['/couveuses', i.id, 'charger']" class="btn btn-outline !min-h-11">{{ tr('common.load') }}</a>
                }
              </div>
            </article>
          }
        </div>
      }

      @if (overview.data(); as o) {
        @if (o.expectedNextMonth && q.data()?.length) {
          <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash">
            <span class="tile"><gg-art name="chick" [size]="30" /></span>
            <span class="flex min-w-0 flex-1 flex-col items-start gap-1"><span class="text-[15px] text-text">{{ tr('pages.incubators.expectedMonth') }}</span><gg-forecast /></span>
            <b class="tnum text-[22px]">≈ {{ o.expectedNextMonth.value }}</b>
          </div>
        }
        @if (o.capacity; as c) {
          @if (c.value.eggsLostPerDay > 0.5) {
            <p class="alert alert-info mt-3 items-center"><gg-icon name="info" [size]="20" /><span>{{ tr('pages.incubators.missingPlaces', { eggsLostPerDay: fmt.number(c.value.eggsLostPerDay, 0), placesMissing: c.value.placesMissing }) }}</span></p>
          }
        }
        @if (o.byBreed.length) {
          <h2 class="section-title">{{ tr('pages.incubators.results') }}</h2>
          @for (b of o.byBreed; track b.breedId) {
            <p class="mt-3 px-1 text-[14px] text-text first-of-type:mt-0">{{ b.name }}</p>
            <dl class="facts !mt-1.5">
              <div><dt>{{ tr('common.fertile') }}</dt><dd><gg-rate [rate]="b.fertility" /></dd></div>
              <div><dt>{{ tr('common.hatching') }}</dt><dd><gg-rate [rate]="b.hatch" /></dd></div>
            </dl>
          }
        }
      }
    </div>
  `,
})
export class IncubatorsPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  protected readonly q = incubatorsQuery();
  protected readonly label = eventLabel;

  protected readonly overview = query<Overview>(
    () => ['reports', 'overview-hatchery'],
    () => '/reports/overview',
    () => ({ from: '0001-01-01', to: this.fmt.today() }),
  );

  protected readonly totalCapacity = computed(() => (this.q.data() ?? []).reduce((a, i) => a + i.capacity, 0));
  protected readonly totalOccupied = computed(() => (this.q.data() ?? []).reduce((a, i) => a + i.occupied, 0));
  protected readonly totalFree = computed(() => this.totalCapacity() - this.totalOccupied());

  async turn(i: Incubator, time: string) {
    try {
      const r = await this.outbox.send(`/incubators/${i.id}/turnings`, { date: this.fmt.today(), time }, tr('common.turnWrite', { name: i.name, time }));
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? tr('common.turnQueued') : tr('common.turnDone', { time }), r.queued ? 'info' : 'ok');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : tr('common.unexpected'));
    }
  }
}
