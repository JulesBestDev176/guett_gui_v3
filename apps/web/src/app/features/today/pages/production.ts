import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BreederPool, Incubator, RearingLot, TodaySummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, StateView } from '../../../shared/ui';

/** Onglet Élevage : le chemin du vivant, des reproducteurs aux lots, puis santé et stocks. */
@Component({
  selector: 'gg-production',
  imports: [RouterLink, Icon, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Élevage" [main]="true" />
    <div class="page">
      @if (today.isPending() || pools.isPending() || incubators.isPending() || lots.isPending()) { <gg-state kind="loading" /> }
      @else if (!today.data() || !pools.data() || !incubators.data() || !lots.data()) {
        <gg-state kind="error" message="Impossible de charger l’élevage."><button retry type="button" class="btn btn-outline" (click)="retry()">Réessayer</button></gg-state>
      } @else {
        <ol class="flex flex-col gap-2">
          @for (s of steps(); track s.path; let last = $last) {
            <li>
              <a [routerLink]="s.path" class="block rounded-card p-[18px] text-ink no-underline" [class]="s.tone">
                <span class="flex items-center justify-between text-[17px] font-bold">{{ s.label }}<gg-icon name="chevron" [size]="20" [stroke]="2.2" /></span>
                <span class="mt-1 flex items-baseline gap-2"><b class="stat-value">{{ fmt.number(s.value) }}</b><span class="text-[17px]">{{ s.unit }}</span></span>
                @if (s.detail) { <span class="mt-1.5 block text-[15px]">{{ s.detail }}</span> }
                @if (s.fill !== null) { <span class="mt-3 block h-2.5 overflow-hidden rounded-full bg-white"><span class="block h-full rounded-full bg-action" [style.width.%]="s.fill"></span></span> }
              </a>
              @if (!last) { <gg-icon name="chevronDown" [size]="20" [stroke]="2.2" color="var(--color-dash)" class="mt-2 !flex justify-center" /> }
            </li>
          }
        </ol>
        <nav class="mt-4 grid grid-cols-2 gap-3" aria-label="Santé et stocks">
          <a routerLink="/sante" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="syringe" [size]="23" /></span>Santé</a>
          <a routerLink="/stocks" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="box" [size]="23" /></span>Stocks</a>
        </nav>
      }
    </div>
  `,
})
export class ProductionPage {
  protected readonly fmt = inject(Format);
  private readonly from = computed(() => this.fmt.today());
  protected readonly today = query<TodaySummary>(() => ['today', this.from()], () => '/today', () => ({ from: this.from() }));
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly incubators = query<Incubator[]>(() => ['incubators'], () => '/incubators');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');

  protected readonly steps = computed(() => {
    const k = this.today.data()?.kpis;
    const pools = this.pools.data() ?? [];
    const active = (this.incubators.data() ?? []).filter((i) => i.status === 'ACTIVE');
    const sum = <T>(list: T[], of: (x: T) => number) => list.reduce((a, x) => a + of(x), 0);
    const males = sum(pools, (p) => p.males);
    const females = sum(pools, (p) => p.females);
    const capacity = sum(active, (i) => i.capacity);
    const birds = sum((this.lots.data() ?? []).filter((l) => l.status === 'ACTIVE'), (l) => l.current);
    const occupied = sum(active, (i) => i.occupied);
    return [
      { path: '/reproducteurs', label: 'Reproducteurs', value: males + females, unit: 'coqs et poules', detail: `${males} ${males > 1 ? 'coqs' : 'coq'}, ${females} ${females > 1 ? 'poules' : 'poule'}`, tone: 'bg-white', fill: null },
      { path: '/oeufs', label: 'Œufs', value: k?.eggsInStock ?? 0, unit: 'en stock', detail: null, tone: 'bg-shell', fill: null },
      { path: '/couveuses', label: 'Couveuses', value: occupied, unit: `places prises sur ${this.fmt.number(capacity)}`, detail: null, tone: 'bg-hatchery', fill: capacity ? (occupied / capacity) * 100 : 0 },
      { path: '/lots', label: 'Lots', value: birds, unit: birds > 1 ? 'sujets' : 'sujet', detail: null, tone: 'bg-white', fill: null },
    ];
  });

  retry() {
    void this.today.refetch();
    void this.pools.refetch();
    void this.incubators.refetch();
    void this.lots.refetch();
  }
}
