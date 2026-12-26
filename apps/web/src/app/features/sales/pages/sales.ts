import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MoneySummary, Order, RearingLot } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, Icon, PageHeader, PathSteps, Scene, Segmented, StateView, type PathStep } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { allAvailabilityQuery, breedsQuery, orderSummary, productArt } from '../data-access/sales';
import { serverText } from '../../../core/i18n/server-text';

const STEPS = ['commandes', 'oeufs', 'poussins', 'poulets'] as const;

/** Onglet Ventes : ce qu'il faut livrer, puis ce qui peut être vendu tout de suite (œufs, poussins, poulets). */
@Component({
  selector: 'gg-sales',
  imports: [Pager, RouterLink, Art, Icon, PageHeader, PathSteps, Scene, Segmented, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.sales')" [main]="true" />
    <gg-scene name="sales" class="tab-scene" [step]="step()" (swiped)="turn($event)" />
    <div class="page">
      <gg-path-steps [steps]="path()" [(step)]="step" [label]="tr('pages.sales.panel')" class="-mx-2.5" />

      <section class="panel" aria-labelledby="panel-title">
        <div class="panel-head">
          @switch (step()) {
            @case (0) { <div><h2 id="panel-title">{{ status() === 'open' ? tr('pages.sales.toDeliver') : status() === 'done' ? tr('pages.sales.delivered') : tr('pages.sales.cancelled') }}</h2>@if (late()) { <p>{{ tr('pages.sales.lateOrders', { count: late() }) }}</p> }</div> }
            @case (1) { <div><h2 id="panel-title">{{ tr('pages.sales.eggsToSell') }}</h2><p>{{ tr('pages.sales.withoutReserved') }}</p></div> }
            @case (2) { <div><h2 id="panel-title">{{ tr('pages.sales.chicksToSell') }}</h2><p>{{ tr('pages.sales.withoutReserved') }}</p></div> }
            @default { <div><h2 id="panel-title">{{ tr('pages.sales.chickensToSell') }}</h2><p>{{ tr('pages.sales.withoutReserved') }}</p></div> }
          }
          @if (session.canWrite()) { <a routerLink="/ventes/commandes/nouvelle" class="btn btn-solid">{{ tr('common.order') }}</a> }
        </div>

        @switch (step()) {
          @case (0) {
            <div class="mb-2.5"><gg-segmented [options]="[{ value: 'open', label: tr('common.ongoing') }, { value: 'done', label: tr('pages.sales.delivered') }, { value: 'cancelled', label: tr('pages.sales.cancelled') }]" [(value)]="status" [label]="tr('common.orders')" /></div>
            @if (q.isPending()) { <gg-state kind="loading" /> }
            @else if (!q.data()?.length) { <gg-state [title]="tr('common.noOrder')" icon="calendar" /> }
            @else {
              <div class="card-flush">
                @for (o of q.data(); track o.id) {
                  <a [routerLink]="['/ventes/commandes', o.id]" class="row">
                    <span class="tile"><gg-art [name]="productArt(o.lines[0]?.product)" [size]="30" /></span>
                    <span class="row-main">
                      <span class="row-title block">{{ o.customerName }}</span>
                      <span class="row-sub block">{{ orderSummary(o) }}</span>
                      <span class="row-sub tnum block">{{ fmt.money(o.totalMinor) }}@if (o.restMinor > 0 && o.status !== 'CANCELLED' && o.restMinor < o.totalMinor) {{{ tr('pages.sales.leftPart', { amount: fmt.money(o.restMinor) }) }} }</span>
                    </span>
                    @if (o.isLate) { <span class="badge badge-bad">{{ tr('common.late') }}</span> }
                    @else if (status() === 'open') { <span class="badge">{{ fmt.day(o.wantedOn) }}</span> }
                    @else { <span class="badge">{{ 'order' | label: o.status }}</span> }
                    <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                  </a>
                }
              </div>
            }
            <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
            @if (owed(); as o) {
              <a routerLink="/argent" [queryParams]="{ voir: 'encaisser' }" class="hero mt-3 !min-h-0 !py-4">
                <b class="tnum text-[21px] leading-tight">{{ fmt.money(o.total) }}</b><span class="hero-sub !mt-0.5">{{ tr('common.toCollectFrom', { count: o.customers }) }}</span>
                <gg-art name="cash" [size]="50" class="hero-art !bottom-3" />
              </a>
            }
          }
          @default {
            @if (loading()) { <gg-state kind="loading" /> }
            @else if (step() === 1) {
              @if (eggs().length) {
                <div class="card-flush">
                  @for (r of eggs(); track r.key) {
                    <div class="row">
                      <span class="tile"><gg-art [name]="r.product === 'HATCHING_EGG' ? 'egg' : 'egg-brown'" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ r.product === 'HATCHING_EGG' ? tr('common.toHatch') : tr('common.toEat') }}, {{ r.breed }}</span><span class="row-sub tnum block">{{ r.price === null ? tr('common.priceToSet') : tr('pages.sales.perEgg', { amount: fmt.money(r.price) }) }}</span></span>
                      <b class="tnum text-[19px]">{{ fmt.number(r.available) }}</b>
                    </div>
                  }
                </div>
              } @else { <gg-state [title]="tr('pages.sales.noEggs')" [message]="tr('pages.sales.noEggsHint')" icon="egg" /> }
            } @else {
              @if (birds().length) {
                <div class="card-flush">
                  @for (l of birds(); track l.id) {
                    <a [routerLink]="['/lots', l.id]" class="row">
                      <span class="tile"><gg-art [name]="step() === 2 ? 'chick' : 'hen'" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ l.breed }}{{ l.bracket ? ', ' + serverText(l.bracket) : '' }}</span><span class="row-sub tnum block">{{ l.price === null ? tr('common.priceToSet') : tr('pages.sales.perBird', { amount: fmt.money(l.price) }) }} ({{ l.code }})</span></span>
                      <b class="tnum text-[19px]">{{ fmt.number(l.available) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                    </a>
                  }
                </div>
              } @else { <gg-state [title]="step() === 2 ? tr('pages.sales.noChicks') : tr('pages.sales.noChickens')" [message]="tr('pages.sales.noBirdsHint')" [icon]="step() === 2 ? 'chick' : 'hen'" /> }
            }
          }
        }
      </section>

      <nav class="actions" [attr.aria-label]="tr('pages.sales.more')">
        <a routerLink="/clients" class="action"><span class="tile"><gg-icon name="users" [size]="22" /></span>{{ tr('common.customers') }}</a>
        <a routerLink="/ventes/prix" class="action"><span class="tile"><gg-icon name="tag" [size]="22" /></span>{{ tr('common.prices') }}</a>
        <a routerLink="/ventes/disponibilites" class="action"><span class="tile"><gg-icon name="calendar" [size]="22" /></span>{{ tr('pages.sales.onDate') }}</a>
      </nav>
    </div>
  `,
})
export class SalesPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly orderSummary = orderSummary;
  protected readonly productArt = productArt;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  /** Étape demandée par l'adresse (?voir=poussins), sinon les commandes. */
  readonly voir = input<string>();
  protected readonly step = linkedSignal(() => Math.max(0, STEPS.indexOf(this.voir() as (typeof STEPS)[number])));
  protected readonly status = signal<string | null>('open');
  protected readonly q = pagedQuery<Order>(() => ['orders', this.status()], () => '/orders', () => ({ status: this.status() }));

  private readonly open = query<Order[]>(() => ['orders-open'], () => '/orders', () => ({ status: 'open' }));
  private readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  private readonly breeds = breedsQuery();
  private readonly rows = allAvailabilityQuery(() => this.breeds.data(), () => this.fmt.today());
  private readonly money = query<MoneySummary>(() => ['money', 'all'], () => '/money/summary', () => ({ month: 'all' }));

  protected readonly loading = computed(() => this.rows.isPending() || this.lots.isPending());
  protected readonly late = computed(() => (this.status() === 'open' ? (this.open.data() ?? []).filter((o) => o.isLate).length : 0));
  protected readonly owed = computed(() => {
    const list = this.money.data()?.receivables ?? [];
    return list.length ? { total: list.reduce((a, r) => a + r.amountMinor, 0), customers: list.length } : null;
  });

  /** Œufs réellement en stock : une prévision n'est pas vendable aujourd'hui. */
  protected readonly eggs = computed(() => (this.rows.data() ?? [])
    .filter((r) => r.product !== 'BIRD' && r.certain - r.reserved > 0)
    .map((r) => ({ key: r.breedId + r.product, product: r.product, breed: this.breed(r.breedId), available: r.certain - r.reserved, price: r.unitPriceMinor }))
    .sort((a, b) => a.product.localeCompare(b.product)));

  private readonly forSale = computed(() => (this.lots.data() ?? [])
    .filter((l) => l.status === 'ACTIVE' && l.goal !== 'RENEWAL' && l.current > l.reserved)
    .map((l) => ({
      id: l.id, code: l.code, breed: this.breed(l.breedId), bracket: l.bracketLabel, grown: l.housingKind === 'GROWER', available: l.current - l.reserved,
      price: (this.rows.data() ?? []).find((r) => r.product === 'BIRD' && r.breedId === l.breedId && r.label === l.bracketLabel)?.unitPriceMinor ?? null,
    })));
  protected readonly birds = computed(() => this.forSale().filter((l) => l.grown === (this.step() === 3)));

  protected readonly path = computed((): PathStep[] => {
    const eggs = this.eggs().reduce((a, r) => a + r.available, 0);
    const birds = (grown: boolean) => this.forSale().filter((l) => l.grown === grown).reduce((a, l) => a + l.available, 0);
    const n = (ready: boolean, v: number) => (ready ? this.fmt.number(v) : '…');
    return [
      { label: tr('common.orders'), value: n(!!this.open.data(), this.open.data()?.length ?? 0), art: 'truck' },
      { label: tr('common.eggs'), value: n(!!this.rows.data(), eggs), art: 'egg' },
      { label: tr('common.chicks'), value: n(!!this.lots.data(), birds(false)), art: 'chick' },
      { label: tr('pages.sales.chickens'), value: n(!!this.lots.data(), birds(true)), art: 'hen' },
    ];
  });

  protected turn(by: 1 | -1) {
    this.step.update((s) => Math.min(STEPS.length - 1, Math.max(0, s + by)));
  }

  private breed(id: string): string {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
