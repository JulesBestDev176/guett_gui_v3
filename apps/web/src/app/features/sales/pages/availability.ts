import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AvailabilityRow, Order } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, DateField, ForecastChip, Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';
import { allAvailabilityQuery, breedsQuery, productArt, whatsappLink } from '../data-access/sales';

/** Ce qu'on peut promettre à une date : tous les articles, avec le détail certain / prévu / réservé. */
@Component({
  selector: 'gg-availability',
  imports: [Art, DateField, ForecastChip, Icon, PageHeader, RouterLink, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="À vendre à une date" />
    <div class="page !pb-40">
      <gg-date-field label="Le client les veut pour le" [(value)]="date" [min]="fmt.today()" />

      @if (q.isPending()) { <div class="mt-3.5"><gg-state kind="loading" /></div> }
      @else if (q.isError()) { <div class="mt-3.5"><gg-state kind="error" message="Impossible de charger les disponibilités."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state></div> }
      @else if (!rows().length) { <div class="mt-3.5"><gg-state title="Rien à vendre à cette date" message="Les œufs en stock, les lots et les éclosions prévues apparaîtront ici." icon="box" /></div> }
      @else {
        <div class="card-flush mt-3.5">
          @for (r of rows(); track key(r)) {
            <button type="button" class="row" (click)="opened.set(r)">
              <span class="tile"><gg-art [name]="productArt(r.product)" [size]="30" /></span>
              <span class="row-main"><span class="row-title block">{{ title(r) }}</span><span class="row-sub block tnum">{{ r.unitPriceMinor === null ? 'Prix à fixer' : fmt.money(r.unitPriceMinor) }}</span></span>
              @if (r.includesForecast) { <gg-forecast /> }
              <b class="tnum text-[19px]">{{ r.includesForecast ? '≈ ' : '' }}{{ fmt.number(r.available) }}</b>
              <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
            </button>
          }
        </div>
        <p class="hint mt-3 px-1">Ce qui est déjà réservé n’est pas compté.</p>
        <a class="btn btn-outline mt-4 w-full" [href]="shareLink()" target="_blank" rel="noopener"><gg-icon name="share" [size]="18" />Partager sur WhatsApp</a>
      }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><a routerLink="/ventes/commandes/nouvelle" class="btn btn-primary">Prendre une commande</a></div> }

    <gg-sheet [open]="!!opened()" (openChange)="!$event && opened.set(null)" [title]="opened() ? title(opened()!) : ''">
      @if (opened(); as r) {
        <p class="hint -mt-2 mb-3">Le {{ fmt.day(date(), { relative: false }) }}</p>
        <div class="card-flush">
          <div class="row"><span class="row-main">{{ r.product === 'BIRD' ? 'Déjà dans les lots' : 'En stock' }}</span><b class="tnum">{{ fmt.number(r.certain) }}</b></div>
          <div class="row"><span class="row-main flex items-center gap-2">Prévus <gg-forecast /></span><b class="tnum">≈ {{ fmt.number(r.forecast) }}</b></div>
          <div class="row"><span class="row-main">Réservés</span><b class="tnum">− {{ fmt.number(r.reserved) }}</b></div>
          <div class="row"><span class="row-main font-semibold">Disponibles</span><b class="tnum text-[22px] text-brand-text">{{ r.includesForecast ? '≈ ' : '' }}{{ fmt.number(r.available) }}</b></div>
        </div>
        @if (reservations().length) {
          <h3 class="label mt-4">Réservés par</h3>
          <div class="card-flush">
            @for (o of reservations(); track o.id) {
              <a [routerLink]="['/ventes/commandes', o.id]" class="row"><span class="row-main"><span class="row-title block">{{ o.customerName }}</span><span class="row-sub block">Pour le {{ fmt.day(o.wantedOn, { relative: false }) }}</span></span><b class="tnum">{{ o.quantity }}</b></a>
            }
          </div>
        }
        @if (r.includesForecast) { <p class="hint mt-3 px-1">Une partie vient des éclosions prévues : à confirmer au client.</p> }
      }
    </gg-sheet>
  `,
})
export class AvailabilityPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly productArt = productArt;
  private readonly breeds = breedsQuery();
  protected readonly date = signal<string>(this.fmt.today());
  protected readonly opened = signal<AvailabilityRow | null>(null);
  protected readonly q = allAvailabilityQuery(() => this.breeds.data(), () => this.date());
  private readonly openOrders = query<Order[]>(() => ['orders-open'], () => '/orders', () => ({ status: 'open' }));

  protected readonly rows = computed(() => (this.q.data() ?? [])
    .filter((r) => r.certain + r.forecast > 0)
    .sort((a, b) => (a.product === 'BIRD' ? 1 : 0) - (b.product === 'BIRD' ? 1 : 0)));

  /** Commandes ouvertes qui réservent l'article affiché : leur somme est la ligne « Réservés ». */
  protected readonly reservations = computed(() => {
    const ids = this.opened()?.reservedLineIds ?? [];
    return (this.openOrders.data() ?? [])
      .map((o) => ({ id: o.id, customerName: o.customerName, wantedOn: o.wantedOn, quantity: o.lines.filter((l) => ids.includes(l.id)).reduce((a, l) => a + l.quantity - l.delivered, 0) }))
      .filter((o) => o.quantity > 0)
      .sort((a, b) => a.wantedOn.localeCompare(b.wantedOn));
  });

  protected readonly shareLink = computed(() => {
    const lines = this.rows().filter((r) => r.available > 0).map((r) => `\u2022 ${this.title(r)} : ${r.includesForecast ? 'environ ' : ''}${r.available}${r.unitPriceMinor !== null ? ` à ${this.fmt.money(r.unitPriceMinor)}` : ''}`);
    return whatsappLink(`${this.session.farm()?.name ?? ''}, le ${this.fmt.day(this.date(), { relative: false })}\n${lines.join('\n') || 'Plus rien de disponible à cette date.'}`);
  });

  protected key(r: AvailabilityRow): string {
    return r.breedId + r.product + (r.ageBracketId ?? '');
  }

  protected title(r: AvailabilityRow): string {
    const breed = this.breeds.data()?.find((b) => b.id === r.breedId)?.name ?? '';
    return `${r.product === 'HATCHING_EGG' ? 'Œufs à couver' : r.product === 'TABLE_EGG' ? 'Œufs à manger' : r.label}, ${breed}`;
  }
}
