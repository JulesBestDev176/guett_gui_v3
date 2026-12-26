import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, HistoricalHatch, Housing, RearingLot } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Icon, PageHeader, Segmented, StateView, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-lots',
  imports: [Art, Icon, PageHeader, Pager, RouterLink, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.lots.lots')" backTo="/elevage" />
    <div class="page">
      <section class="hero">
        <gg-art name="chicks" [size]="72" class="hero-art" />
        <p class="hero-value">{{ fmt.number(summary.data()?.current ?? 0) }} <small>{{ tr('common.birds') }}</small></p>
        <p class="hero-sub">{{ summary.data()?.reserved ? tr('pages.lots.reserved', { reserved: fmt.number(summary.data()!.reserved) }) : tr('pages.lots.noneReserved') }}</p>
      </section>
      @if (session.canWrite()) {
        <div class="actions">
          <a routerLink="/lots/deces" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>{{ tr('common.recordDeath') }}</a>
          <a routerLink="/sante" class="action"><span class="tile"><gg-icon name="heart" [size]="21" /></span>{{ tr('common.health') }}</a>
          <a routerLink="/ventes/commandes/nouvelle" class="action"><span class="tile"><gg-icon name="calendar" [size]="21" /></span>{{ tr('common.order') }}</a>
        </div>
      }
      <div class="mt-4"><gg-segmented [options]="filters()" [(value)]="breed" [label]="tr('pages.lots.breedsLabel')" [scrollable]="true" /></div>

      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state [title]="tr('common.noLot')" [message]="tr('common.lotsHint')" icon="chick" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (l of q.data(); track l.id) {
            <a [routerLink]="['/lots', l.id]" class="row">
              <span class="tile"><gg-art [name]="l.housingKind === 'BROODER' || !l.housingKind ? 'chick' : 'hen'" [size]="30" /></span>
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ ageLabel(l.ageDays) }}, {{ l.housingName ?? tr('common.noHousing') }}{{ l.sex !== 'MIXED' ? ', ' + (l.sex === 'MALE' ? tr('common.roostersWord') : tr('common.hensWord')) : '' }}</span>
              </span>
              <span class="text-end"><b class="tnum block text-[18px]">{{ l.current }}</b>@if (l.reserved) { <span class="text-[13px] text-soon">{{ tr('pages.lots.reservedCount', { reserved: l.reserved }) }}</span> } @else if (l.healthAlert) { <span class="text-[13px] text-bad">{{ tr('common.watch') }}</span> }</span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      }

      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />

      <details class="card mt-3">
        <summary class="min-h-11 cursor-pointer py-2 font-semibold">
          {{ tr('pages.lots.pastHatches') }}
          @if (historical.data()) { <span class="ms-1 tnum text-text">{{ tr('pages.lots.pastCount', { historical: fmt.number(summary.data()?.historical ?? 0) }) }}</span> }
        </summary>
        <p class="hint mb-3">{{ tr('pages.lots.pastHint') }}</p>
        <a routerLink="/bilans" class="btn btn-soft mb-3">{{ tr('pages.lots.seeReports') }}</a>
        @if (historical.isPending()) {
          <gg-state kind="loading" />
        } @else if (historical.isError()) {
          <gg-state kind="error" [message]="tr('pages.lots.pastError')">
            <button retry type="button" class="btn btn-outline" (click)="historical.refetch()">{{ tr('common.retry') }}</button>
          </gg-state>
        } @else {
          <div class="card-flush">
            @for (entry of historical.data(); track entry.id) {
              <div class="row">
                <span class="row-main">
                  <span class="row-title block">{{ fmt.day(entry.hatchedOn, { relative: false }) }} {{ entry.hatchedOn.slice(0, 4) }}</span>
                  <span class="row-sub block">{{ breedName(entry.breedId) }}{{ entry.source ? ' · ' + entry.source : '' }}</span>
                </span>
                <span class="text-end tnum">
                  <b class="block">{{ tr('pages.lots.hatched', { hatched: fmt.number(entry.hatched) }) }}</b>
                  @if (entry.deaths) { <span class="row-sub block">{{ tr('pages.lots.deaths', { deaths: entry.deaths }) }}</span> }
                </span>
              </div>
            } @empty { <p class="p-3 text-detail">{{ tr('pages.lots.noPast') }}</p> }
          </div>
        }
        <gg-pager [page]="historical.page" [hasNext]="historical.hasNext()" [busy]="historical.isPending()" />
      </details>

      <h2 class="section-title">{{ tr('common.housings') }}</h2>
      <div class="card-flush">
        @for (h of housings.data(); track h.id) {
          <div class="row">
            <span class="row-main"><span class="row-title block">{{ h.name }}</span>
              <span class="gauge mt-2 block max-w-[220px]"><span class="block h-full" [style.width.%]="(h.occupied / h.capacity) * 100"></span></span></span>
            <span class="tnum text-[15px]"><b>{{ h.free }}</b><span class="ms-1 text-text">{{ tr('common.freeOf', { capacity: h.capacity }) }}</span></span>
          </div>
        }
      </div>
    </div>
  `,
})
export class LotsPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly breed = signal<string | null>('');
  protected readonly q = pagedQuery<RearingLot>(() => ['rearing-lots'], () => '/rearing-lots', () => ({ breedId: this.breed() }));
  protected readonly historical = pagedQuery<HistoricalHatch>(() => ['historical-hatches'], () => '/historical-hatches', () => ({ breedId: this.breed() }));
  protected readonly summary = query<{ current: number; reserved: number; historical: number }>(
    () => ['rearing-lots', 'summary'], () => '/rearing-lots/summary', () => ({ breedId: this.breed() }),
  );
  protected readonly housings = query<Housing[]>(() => ['housings'], () => '/housings');
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly filters = computed<Option<string | null>[]>(() => [{ value: '', label: tr('common.all') }, ...(this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name }))]);
  protected breedName(id: string): string {
    return this.breeds.data()?.find((breed) => breed.id === id)?.name ?? tr('common.breed');
  }

  ageLabel(d: number) {
    if (d < 7) return tr('age.days', { n: d });
    if (d < 60) return tr('age.weeks', { n: Math.floor(d / 7) });
    return tr('age.months', { n: Math.floor(d / 30) });
  }
}
