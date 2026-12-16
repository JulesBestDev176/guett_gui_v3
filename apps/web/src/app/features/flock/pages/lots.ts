import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, HistoricalHatch, Housing, RearingLot } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, Segmented, StateView, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-lots',
  imports: [RouterLink, Icon, PageHeader, ProductionNav, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Lots" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
      <div class="grid grid-cols-2 gap-3">
        <div class="kpi"><span class="kpi-value">{{ fmt.number(total()) }}</span><span class="kpi-label">Sujets présents</span></div>
        <div class="kpi"><span class="kpi-value">{{ fmt.number(reserved()) }}</span><span class="kpi-label">Réservés</span></div>
      </div>
      <div class="mt-4"><gg-segmented [options]="filters()" [(value)]="breed" label="Race des lots" [scrollable]="true" /></div>

      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!shown().length) { <div class="mt-3"><gg-state title="Aucun lot" message="Les poussins sortis des couveuses forment un lot." icon="chick" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (l of shown(); track l.id) {
            <a [routerLink]="['/lots', l.id]" class="row">
              <span class="row-icon"><gg-icon [name]="l.housingKind === 'BROODER' || !l.housingKind ? 'chick' : 'hen'" [badge]="l.healthAlert ? 'bad' : null" /></span>
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ ageLabel(l.ageDays) }} · {{ l.housingName ?? 'sans bâtiment' }}{{ l.sex !== 'MIXED' ? ' · ' + (l.sex === 'MALE' ? 'coqs' : 'poules') : '' }}</span>
              </span>
              <span class="text-right"><b class="tnum block text-[18px]">{{ l.current }}</b>@if (l.reserved) { <span class="text-[13px] text-soon">{{ l.reserved }} réservés</span> }</span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      }

      <details class="card mt-4">
        <summary class="min-h-11 cursor-pointer py-2 font-semibold">
          Éclosions historiques
          @if (historical.data()) { <span class="ml-1 tnum text-text">· {{ fmt.number(historicalTotal()) }} éclos</span> }
        </summary>
        <p class="hint mb-3">Les éclosions retracent la production passée. Les sujets présents sont comptés séparément.</p>
        <a routerLink="/bilans" class="btn btn-outline mb-3">Voir les ventes dans les bilans</a>
        @if (historical.isPending()) {
          <gg-state kind="loading" />
        } @else if (historical.isError()) {
          <gg-state kind="error" message="Impossible de charger les éclosions historiques.">
            <button retry type="button" class="btn btn-outline" (click)="historical.refetch()">Réessayer</button>
          </gg-state>
        } @else {
          <div class="card-flush">
            @for (entry of historicalShown(); track entry.id) {
              <div class="row">
                <span class="row-main">
                  <span class="row-title block">{{ fmt.day(entry.hatchedOn, { relative: false }) }} {{ entry.hatchedOn.slice(0, 4) }}</span>
                  <span class="row-sub block">{{ breedName(entry.breedId) }}{{ entry.source ? ' · ' + entry.source : '' }}</span>
                </span>
                <span class="text-right tnum">
                  <b class="block">{{ fmt.number(entry.hatched) }} éclos</b>
                  @if (entry.deaths) { <span class="row-sub block">{{ entry.deaths }} décès</span> }
                </span>
              </div>
            } @empty { <p class="p-3 text-detail">Aucune éclosion historique enregistrée.</p> }
          </div>
        }
      </details>

      <h2 class="section-title">Bâtiments</h2>
      <div class="card-flush">
        @for (h of housings.data(); track h.id) {
          <div class="row">
            <span class="row-main"><span class="row-title block">{{ h.name }}</span>
              <span class="gauge mt-2 block max-w-[220px]"><span class="block h-full" [style.width.%]="(h.occupied / h.capacity) * 100"></span></span></span>
            <span class="tnum text-[15px]"><b>{{ h.free }}</b> <span class="text-text">libres / {{ h.capacity }}</span></span>
          </div>
        }
      </div>
      @if (session.canWrite()) { <a routerLink="/lots/deces" class="btn btn-outline mt-4 w-full"><gg-icon name="chick" badge="minus" [size]="22" />Noter des décès</a> }
    </div>
  `,
})
export class LotsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly q = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly historical = query<HistoricalHatch[]>(() => ['historical-hatches'], () => '/historical-hatches');
  protected readonly historicalShown = computed(() => (this.historical.data() ?? []).filter((row) => !this.breed() || row.breedId === this.breed()));
  protected readonly historicalTotal = computed(() => this.historicalShown().reduce((sum, row) => sum + row.hatched, 0));
  protected readonly housings = query<Housing[]>(() => ['housings'], () => '/housings');
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly breed = signal<string | null>('');
  protected readonly filters = computed<Option<string | null>[]>(() => [{ value: '', label: 'Toutes' }, ...(this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name }))]);
  protected readonly shown = computed(() => (this.q.data() ?? []).filter((l) => !this.breed() || l.breedId === this.breed()));
  protected readonly total = computed(() => this.shown().reduce((a, l) => a + l.current, 0));
  protected readonly reserved = computed(() => this.shown().reduce((a, l) => a + l.reserved, 0));

  protected breedName(id: string): string {
    return this.breeds.data()?.find((breed) => breed.id === id)?.name ?? 'Race';
  }

  ageLabel(d: number) {
    if (d < 7) return `${d} j`;
    if (d < 60) return `${Math.floor(d / 7)} sem.`;
    return `${Math.floor(d / 30)} mois`;
  }
}
