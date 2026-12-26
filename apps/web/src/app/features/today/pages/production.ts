import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool, EggCollection, EggStockSummary, HealthEpisode, IncubationBatch, Incubator, LayingDay, RearingLot, StockItem } from '@guettgui/contracts';
import { addDays, diffDays } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Icon, PageHeader, PathSteps, Scene, StateView, type PathStep } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

const STEPS = ['cheptel', 'oeufs', 'couveuses', 'poussins'] as const;

/** Onglet Élevage : le chemin du vivant, des reproducteurs aux poussins. Le fermier marche jusqu'à l'étape ouverte. */
@Component({
  selector: 'gg-production',
  imports: [RouterLink, Art, Icon, PageHeader, PathSteps, Scene, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.farm')" [main]="true" />
    <gg-scene name="breeding" class="tab-scene" [step]="step()" (swiped)="turn($event)" />
    <div class="page">
      <gg-path-steps [steps]="path()" [(step)]="step" [label]="tr('pages.production.path')" class="-mx-2.5" />

      @if (pending()) { <div class="mt-4"><gg-state kind="loading" /></div> }
      @else if (failed()) {
        <div class="mt-4"><gg-state kind="error" [message]="tr('pages.production.error')"><button retry type="button" class="btn btn-outline" (click)="retry()">{{ tr('common.retry') }}</button></gg-state></div>
      } @else {
        @switch (step()) {
          @case (0) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">{{ tr('pages.production.roostersAndHens') }}</h2><p>{{ count(males(), 'rooster') }}, {{ count(females(), 'hen') }}</p></div>
                @if (session.canWrite()) { <a routerLink="/oeufs/ponte" class="btn btn-solid">{{ tr('common.recordLaying') }}</a> }
              </div>
              @if (pools.data()!.length) {
                <div class="card-flush">
                  @for (p of pools.data(); track p.id) {
                    <a [routerLink]="['/reproducteurs', p.id]" class="row">
                      <span class="tile"><gg-art name="hen" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ breed(p.breedId) }}</span><span class="row-sub block">{{ count(p.males, 'rooster') }}, {{ count(p.females, 'hen') }}</span></span>
                      @if (laidToday(p.id); as c) { <span class="badge">{{ count(c.collected, 'egg') }}</span> }
                      @else if (p.females) { <span class="badge badge-soon">{{ tr('pages.production.toRecord') }}</span> }
                      <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                    </a>
                  }
                </div>
              } @else { <gg-state [title]="tr('common.none')" [message]="tr('common.noneHint')" icon="hen" /> }
              <a routerLink="/reproducteurs" class="btn btn-ghost mt-1 w-full">{{ tr('pages.production.allBreeders') }}</a>
            </section>
          }
          @case (1) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">{{ tr('pages.production.eggsInStock') }}</h2>@if (stock.data()!.soon) { <p>{{ tr('pages.production.soon', { soon: stock.data()!.soon }) }}</p> } @else { <p>{{ tr('pages.production.inTotal', { total: fmt.number(stock.data()!.total) }) }}</p> }</div>
                @if (session.canWrite() && toFill(); as id) { <a [routerLink]="['/couveuses', id, 'charger']" class="btn btn-solid">{{ tr('common.load') }}</a> }
              </div>
              @if (week().max) {
                <div class="card-flush">
                  <p class="px-4 pt-3.5 text-[14px] font-bold">{{ tr('common.weekLaying') }}</p>
                  <ol class="week">
                    @for (d of week().days; track d.date) {
                      <li [class.on]="d.date === fmt.today()"><span class="sr-only">{{ fmt.day(d.date) }} : </span><b>{{ d.eggs }}</b><i [style.height.px]="(d.eggs / week().max) * 66"></i><span aria-hidden="true">{{ d.letter }}</span></li>
                    }
                  </ol>
                </div>
              }
              <div class="card-flush mt-2.5">
                <a routerLink="/oeufs" class="row"><span class="tile"><gg-art name="egg" [size]="30" /></span><span class="row-main"><span class="row-title block">{{ tr('common.toHatch') }}</span><span class="row-sub block">{{ tr('pages.production.toHatchHint') }}</span></span><b class="tnum text-[18px]">{{ fmt.number(stock.data()!.hatchable) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" /></a>
                <a routerLink="/oeufs" class="row"><span class="tile"><gg-art name="egg-brown" [size]="30" /></span><span class="row-main"><span class="row-title block">{{ tr('pages.production.toEat') }}</span><span class="row-sub block">{{ tr('pages.production.toEatHint') }}</span></span><b class="tnum text-[18px]">{{ fmt.number(stock.data()!.table) }}</b><gg-icon name="chevron" [size]="18" color="var(--color-dash)" /></a>
              </div>
              <a routerLink="/oeufs" class="btn btn-ghost mt-1 w-full">{{ tr('pages.production.allEggs') }}</a>
            </section>
          }
          @case (2) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">{{ tr('pages.production.usedPlaces') }}</h2><p>{{ count(free(), 'placeLeft') }}</p></div>
                @if (session.canWrite() && ready()) { <a routerLink="/sorties/nouvelle" class="btn btn-solid">{{ tr('common.takeOut') }}</a> }
                @else if (session.canWrite() && toFill(); as id) { <a [routerLink]="['/couveuses', id, 'charger']" class="btn btn-solid">{{ tr('common.load') }}</a> }
              </div>
              @for (i of incubators.data(); track i.id) {
                <article class="card-flush mb-2.5">
                  <a [routerLink]="['/couveuses', i.id]" class="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3.5 no-underline hover:bg-tile-2">
                    <span><b class="block text-[16px]">{{ i.name }}</b><span class="text-[13.5px] text-text">{{ i.status !== 'ACTIVE' ? tr('common.maintenance') : i.type === 'MANUAL' ? tr('common.manual') : tr('common.automatic') }}</span></span>
                    <span class="tnum text-[22px] font-bold">{{ i.occupied }}<small class="text-[13.5px] font-medium text-text"> {{ tr('common.places', { capacity: i.capacity }) }}</small></span>
                  </a>
                  @for (b of batchesOf(i.id); track b.id) {
                    <a [routerLink]="['/chargements', b.id]" class="block border-t-[1.5px] border-line px-4 pb-3.5 pt-[11px] no-underline hover:bg-tile-2">
                      <span class="flex items-center justify-between gap-2 text-[14.5px]"><b>{{ tr('common.batchShort', { n: b.number, present: b.readyToTransfer ? count(b.readyToTransfer, 'chick') : count(b.present, 'egg') }) }}</b>
                        @if (due(b); as d) { <span class="badge badge-soon">{{ d }}</span> } @else { <span class="text-[13px] text-text">{{ next(b) }}</span> }</span>
                      <span class="mt-2 flex items-center gap-3"><span class="gauge flex-1" role="img" [attr.aria-label]="tr('pages.production.dayOf', { n: b.day, count: length(b) })"><span [style.width.%]="(100 * min(b.day, length(b))) / length(b)"></span></span><b class="tnum text-[13.5px] text-brand-text">{{ tr('common.dayShort', { n: b.day }) }}</b></span>
                    </a>
                  }
                </article>
              } @empty { <gg-state [title]="tr('pages.incubators.none')" [message]="tr('pages.production.noIncubatorHint')" icon="incubator" /> }
              <a routerLink="/couveuses" class="btn btn-ghost w-full">{{ tr('pages.production.allIncubators') }}</a>
            </section>
          }
          @case (3) {
            <section class="panel" aria-labelledby="panel-title">
              <div class="panel-head">
                <div><h2 id="panel-title">{{ tr('common.chicksAndChickens') }}</h2><p>{{ count(active().length, 'lotOngoing') }}</p></div>
                @if (session.canWrite() && active().length) { <a routerLink="/lots/deces" class="btn btn-solid">{{ tr('common.recordDeath') }}</a> }
              </div>
              @if (active().length) {
                <div class="card-flush">
                  @for (l of active(); track l.id) {
                    <a [routerLink]="['/lots', l.id]" class="row">
                      <span class="tile"><gg-art [name]="l.housingKind === 'GROWER' ? 'hen' : 'chick'" [size]="30" /></span>
                      <span class="row-main"><span class="row-title block">{{ l.code }}, {{ breed(l.breedId) }}</span><span class="row-sub block">{{ count(l.current, 'bird') }}, {{ count(l.ageDays, 'day') }}</span></span>
                      @if (l.healthAlert) { <span class="badge badge-bad">{{ tr('common.watch') }}</span> }
                      @else if (l.reserved) { <span class="badge">{{ tr('pages.production.reservedCount', { count: l.reserved }) }}</span> }
                      <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
                    </a>
                  }
                </div>
              } @else { <gg-state [title]="tr('common.noLot')" [message]="tr('common.lotsHint')" icon="chick" /> }
              <a routerLink="/lots" class="btn btn-ghost mt-1 w-full">{{ tr('pages.production.allLots') }}</a>
            </section>
          }
        }

        <nav class="mt-3 grid grid-cols-2 gap-2.5" [attr.aria-label]="tr('pages.production.healthAndStocks')">
          <a routerLink="/sante" class="card flex items-center gap-[11px] !px-3 !py-3 no-underline"><span class="tile"><gg-icon name="heart" [size]="23" /></span><span class="min-w-0 text-[13px] text-text"><b class="block text-[15.5px] text-ink">{{ tr('common.health') }}</b>{{ sick() ? count(sick(), 'caseOngoing') : tr('common.noneInUse') }}</span></a>
          <a routerLink="/stocks" class="card flex items-center gap-[11px] !px-3 !py-3 no-underline"><span class="tile"><gg-icon name="box" [size]="23" /></span><span class="min-w-0 text-[13px] text-text"><b class="block text-[15.5px] text-ink">{{ tr('common.stocks') }}</b>{{ count(stocks.data()?.length ?? 0, 'item') }}</span></a>
        </nav>
      }
    </div>
  `,
})
export class ProductionPage {
  protected readonly tr = tr;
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
      { label: tr('pages.production.livestock'), value: n(this.pools, this.males() + this.females()), art: 'hen' },
      { label: tr('common.eggs'), value: n(this.stock, this.stock.data()?.total ?? 0), art: 'egg' },
      { label: tr('pages.production.inIncubator'), value: n(this.incubators, sum(this.running(), (i) => i.occupied)), art: 'incubator' },
      { label: tr('common.chicks'), value: n(this.lots, sum(this.active(), (l) => l.current)), art: 'chick' },
    ];
  });

  /** Sept derniers jours, toutes races, y compris les jours sans ponte. */
  protected readonly week = computed(() => {
    const today = this.fmt.today();
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const eggs = sum((this.laying.data() ?? []).filter((d) => d.date === date), (d) => d.collected);
      const letter = new Intl.DateTimeFormat(this.fmt.dateLocale(), { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
      return { date, eggs, letter };
    });
    return { days, max: Math.max(0, ...days.map((d) => d.eggs)) };
  });

  protected count(n: number, unit: string): string {
    return tr(`count.${unit}`, { count: n });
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
    if (b.readyToTransfer) return tr('common.toTransfer');
    if (!b.candlings.length && today >= b.calendar.candlingOn) return tr('pages.production.toCandle');
    if (!b.hatched && today >= b.calendar.hatchStartOn) return tr('pages.production.toHatch');
    if (today >= b.calendar.closeOn) return tr('pages.production.toClose');
    return null;
  }

  protected next(b: IncubationBatch): string {
    const [label, date] = !b.candlings.length ? [tr('common.candling'), b.calendar.candlingOn] : !b.hatched ? [tr('common.hatching'), b.calendar.hatchStartOn] : [tr('pages.production.end'), b.calendar.closeOn];
    const n = diffDays(date, this.fmt.today());
    return n === 1 ? tr('pages.production.nextTomorrow', { label }) : tr('pages.production.inDays', { label, n });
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
