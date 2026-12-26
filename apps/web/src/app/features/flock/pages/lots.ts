import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, HistoricalHatch, Housing, RearingLot } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Icon, PageHeader, Segmented, StateView, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-lots',
  imports: [Art, Icon, PageHeader, Pager, RouterLink, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Lots" backTo="/elevage" />
    <div class="page">
      <section class="hero">
        <gg-art name="chicks" [size]="72" class="hero-art" />
        <p class="hero-value">{{ fmt.number(summary.data()?.current ?? 0) }} <small>sujets</small></p>
        <p class="hero-sub">{{ summary.data()?.reserved ? fmt.number(summary.data()!.reserved) + ' déjà réservés' : 'Aucun réservé' }}</p>
      </section>
      @if (session.canWrite()) {
        <div class="actions">
          <a routerLink="/lots/deces" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>Noter un décès</a>
          <a routerLink="/sante" class="action"><span class="tile"><gg-icon name="heart" [size]="21" /></span>Santé</a>
          <a routerLink="/ventes/commandes/nouvelle" class="action"><span class="tile"><gg-icon name="calendar" [size]="21" /></span>Commande</a>
        </div>
      }
      <div class="mt-4"><gg-segmented [options]="filters()" [(value)]="breed" label="Race des lots" [scrollable]="true" /></div>

      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state title="Aucun lot" message="Les poussins sortis des couveuses forment un lot." icon="chick" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (l of q.data(); track l.id) {
            <a [routerLink]="['/lots', l.id]" class="row">
              <span class="tile"><gg-art [name]="l.housingKind === 'BROODER' || !l.housingKind ? 'chick' : 'hen'" [size]="30" /></span>
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ ageLabel(l.ageDays) }}, {{ l.housingName ?? 'sans bâtiment' }}{{ l.sex !== 'MIXED' ? ', ' + (l.sex === 'MALE' ? 'coqs' : 'poules') : '' }}</span>
              </span>
              <span class="text-right"><b class="tnum block text-[18px]">{{ l.current }}</b>@if (l.reserved) { <span class="text-[13px] text-soon">{{ l.reserved }} réservés</span> } @else if (l.healthAlert) { <span class="text-[13px] text-bad">À surveiller</span> }</span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      }

      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />

      <details class="card mt-3">
        <summary class="min-h-11 cursor-pointer py-2 font-semibold">
          Éclosions historiques
          @if (historical.data()) { <span class="ml-1 tnum text-text">· {{ fmt.number(summary.data()?.historical ?? 0) }} éclos</span> }
        </summary>
        <p class="hint mb-3">Les éclosions retracent la production passée. Les sujets présents sont comptés séparément.</p>
        <a routerLink="/bilans" class="btn btn-soft mb-3">Voir les ventes dans les bilans</a>
        @if (historical.isPending()) {
          <gg-state kind="loading" />
        } @else if (historical.isError()) {
          <gg-state kind="error" message="Impossible de charger les éclosions historiques.">
            <button retry type="button" class="btn btn-outline" (click)="historical.refetch()">Réessayer</button>
          </gg-state>
        } @else {
          <div class="card-flush">
            @for (entry of historical.data(); track entry.id) {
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
        <gg-pager [page]="historical.page" [hasNext]="historical.hasNext()" [busy]="historical.isPending()" />
      </details>

      <h2 class="section-title">Bâtiments</h2>
      <div class="card-flush">
        @for (h of housings.data(); track h.id) {
          <div class="row">
            <span class="row-main"><span class="row-title block">{{ h.name }}</span>
              <span class="gauge mt-2 block max-w-[220px]"><span class="block h-full" [style.width.%]="(h.occupied / h.capacity) * 100"></span></span></span>
            <span class="tnum text-[15px]"><b>{{ h.free }}</b><span class="ml-1 text-text">libres / {{ h.capacity }}</span></span>
          </div>
        }
      </div>
    </div>
  `,
})
export class LotsPage {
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
  protected readonly filters = computed<Option<string | null>[]>(() => [{ value: '', label: 'Toutes' }, ...(this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name }))]);
  protected breedName(id: string): string {
    return this.breeds.data()?.find((breed) => breed.id === id)?.name ?? 'Race';
  }

  ageLabel(d: number) {
    if (d < 7) return `${d} j`;
    if (d < 60) return `${Math.floor(d / 7)} sem.`;
    return `${Math.floor(d / 30)} mois`;
  }
}
