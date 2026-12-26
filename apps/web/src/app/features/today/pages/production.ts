import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool, EggCollection, EggStockSummary, HealthEpisode, IncubationBatch, Incubator, LayingDay, RearingLot, StockItem } from '@guettgui/contracts';
import { addDays, diffDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Icon, PageHeader, PathSteps, Scene, StateView, type PathStep } from '../../../shared/ui';

const STEPS = ['cheptel', 'oeufs', 'couveuses', 'poussins'] as const;

/** Onglet Élevage : le chemin du vivant, des reproducteurs aux poussins. Le fermier marche jusqu'à l'étape ouverte. */
@Component({
  selector: 'gg-production',
  imports: [RouterLink, Art, Icon, PageHeader, PathSteps, Scene, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Élevage" [main]="true" />
    <gg-scene name="breeding" class="tab-scene" [step]="step()" (swiped)="turn($event)" />
    <div class="page">
      <gg-path-steps [steps]="path()" [(step)]="step" label="Le parcours de l’élevage" class="-mx-2.5" />

      @if (pending()) { <div class="mt-4"><gg-state kind="loading" /></div> }
      @else if (failed()) {
        <div class="mt-4"><gg-state kind="error" message="Impossible de charger l’élevage."><button retry type="button" class="btn btn-outline" (click)="retry()">Réessayer</button></gg-state></div>
      } @else {
        @switch (step()) {
          @case (0) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">Coqs et poules</h2><p>{{ count(males(), 'coq', 'coqs') }}, {{ count(females(), 'poule', 'poules') }}</p></div>
                @if (session.canWrite()) { <a routerLink="/oeufs/ponte" class="btn btn-solid">Noter la ponte</a> }
              </div>
              @if (pools.data()!.length) {
                <div class="card-flush">
                  @for (p of pools.data(); track p.id) {
                    <a [routerLink]="['/reproducteurs', p.id]" class="row">
                      <span class="tile"><gg-art name="hen" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ breed(p.breedId) }}</span><span class="row-sub block">{{ count(p.males, 'coq', 'coqs') }}, {{ count(p.females, 'poule', 'poules') }}</span></span>
                      @if (laidToday(p.id); as c) { <span class="badge">{{ count(c.collected, 'œuf', 'œufs') }}</span> }
                      @else if (p.females) { <span class="badge badge-soon">À noter</span> }
                      <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                    </a>
                  }
                </div>
              } @else { <gg-state title="Aucun reproducteur" message="Ajoutez vos coqs et vos poules pour commencer." icon="hen" /> }
              <a routerLink="/reproducteurs" class="btn btn-ghost mt-1 w-full">Tous les reproducteurs</a>
            </section>
          }
          @case (1) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">Œufs en stock</h2>@if (stock.data()!.soon) { <p>{{ stock.data()!.soon }} à couver sans attendre</p> } @else { <p>{{ fmt.number(stock.data()!.total) }} en tout</p> }</div>
                @if (session.canWrite() && toFill(); as id) { <a [routerLink]="['/couveuses', id, 'charger']" class="btn btn-solid">Charger</a> }
              </div>
              @if (week().max) {
                <div class="card-flush">
                  <p class="px-4 pt-3.5 text-[14px] font-bold">Ponte de la semaine</p>
                  <ol class="week">
                    @for (d of week().days; track d.date) {
                      <li [class.on]="d.date === fmt.today()"><span class="sr-only">{{ fmt.day(d.date) }} : </span><b>{{ d.eggs }}</b><i [style.height.px]="(d.eggs / week().max) * 66"></i><span aria-hidden="true">{{ d.letter }}</span></li>
                    }
                  </ol>
                </div>
              }
              <div class="card-flush mt-2.5">
                <a routerLink="/oeufs" class="row"><span class="tile"><gg-art name="egg" [size]="30" /></span><span class="row-main"><span class="row-title block">À couver</span><span class="row-sub block">Fécondés et assez frais</span></span><b class="tnum text-[18px]">{{ fmt.number(stock.data()!.hatchable) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" /></a>
                <a routerLink="/oeufs" class="row"><span class="tile"><gg-art name="egg-brown" [size]="30" /></span><span class="row-main"><span class="row-title block">À manger ou à vendre</span><span class="row-sub block">Non fécondés ou trop vieux</span></span><b class="tnum text-[18px]">{{ fmt.number(stock.data()!.table) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" /></a>
              </div>
              <a routerLink="/oeufs" class="btn btn-ghost mt-1 w-full">Tous les œufs</a>
            </section>
          }
          @case (2) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">Places prises</h2><p>{{ count(free(), 'place encore libre', 'places encore libres') }}</p></div>
                @if (session.canWrite() && ready()) { <a routerLink="/sorties/nouvelle" class="btn btn-solid">Sortir</a> }
                @else if (session.canWrite() && toFill(); as id) { <a [routerLink]="['/couveuses', id, 'charger']" class="btn btn-solid">Charger</a> }
              </div>
              @for (i of incubators.data(); track i.id) {
                <article class="card-flush mb-2.5">
                  <a [routerLink]="['/couveuses', i.id]" class="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3.5 no-underline hover:bg-tile-2">
                    <span><b class="block text-[16px]">{{ i.name }}</b><span class="text-[13.5px] text-text">{{ i.status !== 'ACTIVE' ? 'En maintenance' : i.type === 'MANUAL' ? 'Manuelle' : 'Automatique' }}</span></span>
                    <span class="tnum text-[22px] font-bold">{{ i.occupied }}<small class="text-[13.5px] font-medium text-text"> / {{ i.capacity }} places</small></span>
                  </a>
                  @for (b of batchesOf(i.id); track b.id) {
                    <a [routerLink]="['/chargements', b.id]" class="block border-t-[1.5px] border-line px-4 pb-3.5 pt-[11px] no-underline hover:bg-tile-2">
                      <span class="flex items-center justify-between gap-2 text-[14.5px]"><b>N° {{ b.number }}, {{ b.readyToTransfer ? count(b.readyToTransfer, 'poussin', 'poussins') : count(b.present, 'œuf', 'œufs') }}</b>
                        @if (due(b); as d) { <span class="badge badge-soon">{{ d }}</span> } @else { <span class="text-[13px] text-text">{{ next(b) }}</span> }</span>
                      <span class="mt-2 flex items-center gap-3"><span class="gauge flex-1" role="img" [attr.aria-label]="'Jour ' + b.day + ' sur ' + length(b)"><span [style.width.%]="(100 * min(b.day, length(b))) / length(b)"></span></span><b class="tnum text-[13.5px] text-brand-text">J{{ b.day }}</b></span>
                    </a>
                  }
                </article>
              } @empty { <gg-state title="Aucune couveuse" message="Ajoutez vos couveuses dans les réglages." icon="incubator" /> }
              <a routerLink="/couveuses" class="btn btn-ghost w-full">Toutes les couveuses</a>
            </section>
          }
          @case (3) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">Poussins et poulets</h2><p>{{ count(active().length, 'lot en cours', 'lots en cours') }}</p></div>
                @if (session.canWrite() && active().length) { <a routerLink="/lots/deces" class="btn btn-solid">Noter un décès</a> }
              </div>
              @if (active().length) {
                <div class="card-flush">
                  @for (l of active(); track l.id) {
                    <a [routerLink]="['/lots', l.id]" class="row">
                      <span class="tile"><gg-art [name]="l.housingKind === 'GROWER' ? 'hen' : 'chick'" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ l.code }}, {{ breed(l.breedId) }}</span><span class="row-sub block">{{ count(l.current, 'sujet', 'sujets') }}, {{ count(l.ageDays, 'jour', 'jours') }}</span></span>
                      @if (l.healthAlert) { <span class="badge badge-bad">À surveiller</span> }
                      @else if (l.reserved) { <span class="badge">{{ l.reserved }} réservé{{ l.reserved > 1 ? 's' : '' }}</span> }
                      <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                    </a>
                  }
                </div>
              } @else { <gg-state title="Aucun lot" message="Les poussins sortis des couveuses forment un lot." icon="chick" /> }
              <a routerLink="/lots" class="btn btn-ghost mt-1 w-full">Tous les lots</a>
            </section>
          }
        }

        <nav class="mt-3 grid grid-cols-2 gap-2.5" aria-label="Santé et stocks">
          <a routerLink="/sante" class="card flex items-center gap-[11px] !px-3 !py-3 no-underline"><span class="tile"><gg-icon name="heart" [size]="23" /></span><span class="min-w-0 text-[13px] text-text"><b class="block text-[15.5px] text-ink">Santé</b>{{ sick() ? count(sick(), 'cas en cours', 'cas en cours') : 'Rien en cours' }}</span></a>
          <a routerLink="/stocks" class="card flex items-center gap-[11px] !px-3 !py-3 no-underline"><span class="tile"><gg-icon name="box" [size]="23" /></span><span class="min-w-0 text-[13px] text-text"><b class="block text-[15.5px] text-ink">Stocks</b>{{ count(stocks.data()?.length ?? 0, 'article', 'articles') }}</span></a>
        </nav>
      }
    </div>
  `,
})
export class ProductionPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly min = Math.min;
  /** Étape demandée par l'adresse (?voir=couveuses), sinon le cheptel. */
  readonly voir = input<string>();
  protected readonly step = linkedSignal(() => Math.max(0, STEPS.indexOf(this.voir() as (typeof STEPS)[number])));

  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly incubators = query<Incubator[]>(() => ['incubators'], () => '/incubators');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly stock = query<EggStockSummary>(() => ['eggs', 'stock'], () => '/eggs/stock');
  protected readonly batches = query<IncubationBatch[]>(() => ['batches', 'open'], () => '/batches', () => ({ open: true }));
  protected readonly laying = query<LayingDay[]>(() => ['eggs', 'laying', 7], () => '/eggs/laying', () => ({ days: 7 }));
  protected readonly stocks = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  private readonly collections = query<EggCollection[]>(() => ['egg-collections', this.fmt.today()], () => '/egg-collections', () => ({ date: this.fmt.today() }));
  private readonly episodes = query<HealthEpisode[]>(() => ['health-episodes'], () => '/health/episodes');
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');

  protected readonly pending = computed(() => this.pools.isPending() || this.incubators.isPending() || this.lots.isPending() || this.stock.isPending());
  protected readonly failed = computed(() => !this.pools.data() || !this.incubators.data() || !this.lots.data() || !this.stock.data());

  protected readonly males = computed(() => sum(this.pools.data() ?? [], (p) => p.males));
  protected readonly females = computed(() => sum(this.pools.data() ?? [], (p) => p.females));
  private readonly running = computed(() => (this.incubators.data() ?? []).filter((i) => i.status === 'ACTIVE'));
  protected readonly free = computed(() => sum(this.running(), (i) => i.free));
  protected readonly toFill = computed(() => this.running().find((i) => i.free > 0)?.id ?? null);
  protected readonly ready = computed(() => sum(this.batches.data() ?? [], (b) => b.readyToTransfer));
  protected readonly active = computed(() => (this.lots.data() ?? []).filter((l) => l.status === 'ACTIVE'));
  protected readonly sick = computed(() => (this.episodes.data() ?? []).filter((e) => !e.endedOn).length);

  protected readonly path = computed((): PathStep[] => {
    const n = (q: { data(): unknown }, value: number) => (q.data() ? this.fmt.number(value) : '…');
    return [
      { label: 'Cheptel', value: n(this.pools, this.males() + this.females()), art: 'hen' },
      { label: 'Œufs', value: n(this.stock, this.stock.data()?.total ?? 0), art: 'egg' },
      { label: 'En couveuse', value: n(this.incubators, sum(this.running(), (i) => i.occupied)), art: 'incubator' },
      { label: 'Poussins', value: n(this.lots, sum(this.active(), (l) => l.current)), art: 'chick' },
    ];
  });

  /** Sept derniers jours, toutes races, y compris les jours sans ponte. */
  protected readonly week = computed(() => {
    const today = this.fmt.today();
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const eggs = sum((this.laying.data() ?? []).filter((d) => d.date === date), (d) => d.collected);
      const letter = new Intl.DateTimeFormat(this.fmt.locale(), { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
      return { date, eggs, letter };
    });
    return { days, max: Math.max(0, ...days.map((d) => d.eggs)) };
  });

  protected count(n: number, one: string, many: string): string {
    return `${this.fmt.number(n)} ${n > 1 ? many : one}`;
  }

  protected breed(id: string): string {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }

  protected laidToday(poolId: string): EggCollection | null {
    return this.collections.data()?.find((c) => c.poolId === poolId) ?? null;
  }

  protected batchesOf(incubatorId: string): IncubationBatch[] {
    return (this.batches.data() ?? []).filter((b) => b.incubatorId === incubatorId);
  }

  /** Durée prévue du chargement, d'après son propre calendrier (paramètres de la race). */
  protected length(b: IncubationBatch): number {
    return Math.max(1, diffDays(b.calendar.hatchStartOn, b.calendar.loadedOn));
  }

  /** Ce qui est à faire aujourd'hui sur ce chargement, s'il y a lieu. */
  protected due(b: IncubationBatch): string | null {
    const today = this.fmt.today();
    if (b.readyToTransfer) return 'À sortir';
    if (!b.candlings.length && today >= b.calendar.candlingOn) return 'À mirer';
    if (!b.hatched && today >= b.calendar.hatchStartOn) return 'Éclosion à noter';
    if (today >= b.calendar.closeOn) return 'À clôturer';
    return null;
  }

  protected next(b: IncubationBatch): string {
    const [label, date] = !b.candlings.length ? ['Mirage', b.calendar.candlingOn] : !b.hatched ? ['Éclosion', b.calendar.hatchStartOn] : ['Fin', b.calendar.closeOn];
    const n = diffDays(date, this.fmt.today());
    return n === 1 ? `${label} demain` : `${label} dans ${n} jours`;
  }

  protected turn(by: 1 | -1) {
    this.step.update((s) => Math.min(STEPS.length - 1, Math.max(0, s + by)));
  }

  protected retry() {
    void this.pools.refetch();
    void this.incubators.refetch();
    void this.lots.refetch();
    void this.stock.refetch();
  }
}

function sum<T>(list: readonly T[], of: (x: T) => number): number {
  return list.reduce((total, x) => total + of(x), 0);
}
