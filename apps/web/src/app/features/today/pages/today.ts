import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TaskKind, TodaySummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Avatar, Icon, PageHeader, StateView, type IconName } from '../../../shared/ui';

/** Pictogramme et verbe de chaque tâche : le bouton dit ce qui va se passer. */
const TASKS: Record<TaskKind, { icon: IconName; action: string }> = {
  LAYING: { icon: 'egg', action: 'Noter la ponte' },
  CANDLING: { icon: 'candle', action: 'Mirer' },
  HATCH: { icon: 'eggCracked', action: 'Noter l’éclosion' },
  TRANSFER: { icon: 'chick', action: 'Sortir les poussins' },
  CLOSE: { icon: 'flag', action: 'Clôturer' },
  TURNING: { icon: 'turn', action: 'Voir la couveuse' },
  DELIVERY: { icon: 'truck', action: 'Livrer' },
  VACCINATION: { icon: 'syringe', action: 'Voir le vaccin' },
  RECURRING_EXPENSE: { icon: 'cash', action: 'Confirmer' },
  FILL_INCUBATOR: { icon: 'incubator', action: 'Charger' },
};
/** Au-delà, une rangée d'œufs ne tient plus sur un téléphone. */
const MAX_EGGS = 9;

/** Aujourd'hui (UC-14) : d'abord quoi faire maintenant, ensuite le reste, enfin l'état de l'élevage. */
@Component({
  selector: 'gg-today',
  imports: [RouterLink, Icon, Avatar, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="title()" [kicker]="dateLabel()" [main]="true">
      <div hero class="mt-4 pb-[72px]">
        @if (q.data(); as t) {
          @if (total() > 0) {
            <div class="flex items-center gap-3">
              @if (total() <= maxEggs) {
                <div class="flex gap-1" role="img" [attr.aria-label]="t.doneCount + ' tâches faites sur ' + total()">
                  @for (done of eggs(); track $index) {
                    <span class="egg-shape flex h-[25px] w-5 items-center justify-center border-[1.5px] pt-0.5 text-ink" [class]="done ? 'border-now bg-now' : 'border-[#a9c7b4]'">@if (done) { <gg-icon name="check" [size]="13" [stroke]="3" /> }</span>
                  }
                </div>
              }
              <p class="tnum text-[16px] font-semibold">{{ t.doneCount }} sur {{ total() }} déjà fait{{ t.doneCount > 1 ? 's' : '' }}</p>
            </div>
          }
        }
      </div>
    </gg-page-header>

    <div class="page relative -mt-[92px]">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (q.isError() && !q.data()) { <gg-state kind="error" [offline]="true"><button retry class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state> }
      @else if (q.data(); as t) {
        @if (first(); as task) {
          <section class="rounded-hero bg-now p-5" aria-label="À faire en premier">
            @if (task.status === 'LATE') { <p class="mb-3 flex items-center gap-2 text-[16px] font-bold"><gg-icon name="warning" [size]="20" [stroke]="2.3" />En retard</p> }
            @else { <p class="mb-3 flex items-center gap-2 text-[16px] font-bold"><gg-icon [name]="tasks[task.kind].icon" [size]="20" [stroke]="2.1" />{{ task.time ? 'À ' + task.time : 'Maintenant' }}</p> }
            <h2 class="text-[28px] font-bold leading-[1.1]">{{ task.label }}</h2>
            @if (task.detail) { <p class="mt-1.5 text-[17px]">{{ task.detail }}</p> }
            <a [routerLink]="path(task.route)" [queryParams]="params(task.route)" class="btn mt-4 !min-h-14 w-full !rounded-[20px] bg-ink !text-[18px] text-white">{{ tasks[task.kind].action }}</a>
          </section>
        } @else {
          <section class="flex items-center gap-4 rounded-hero bg-now p-5">
            <span class="tile !bg-white/60 !text-ink"><gg-icon name="check" [size]="24" [stroke]="2.4" /></span>
            <p class="text-[17px]"><b class="block font-display text-[22px]">Tout est fait</b>Rien d’autre à faire aujourd’hui.</p>
          </section>
        }

        @for (a of t.urgent; track a.id) {
          <a [routerLink]="a.route" class="alert mt-3 items-center !text-[16px] no-underline" [class.alert-bad]="a.severity === 'CRITICAL'" [class.alert-soon]="a.severity !== 'CRITICAL'">
            <gg-icon name="warning" [size]="22" [stroke]="2.1" /><span class="min-w-0 flex-1 font-semibold">{{ a.title }}</span><gg-icon name="chevron" [size]="18" />
          </a>
        }

        @if (next().length) {
          <h2 class="section-title">Ensuite</h2>
          <div class="card-flush">
            @for (task of next(); track task.id) {
              <a [routerLink]="path(task.route)" [queryParams]="params(task.route)" class="row !min-h-[76px]">
                <span class="tile"><gg-icon [name]="tasks[task.kind].icon" [size]="23" /></span>
                <span class="row-main"><span class="row-title block">{{ task.label }}</span>@if (task.detail) { <span class="row-sub block">{{ task.detail }}</span> }</span>
                @if (task.status === 'LATE') { <span class="badge badge-bad">Retard</span> }
                @else if (task.time) { <span class="badge tnum">{{ task.time }}</span> }
                <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
              </a>
            }
          </div>
        }

        <h2 class="section-title">L’élevage en ce moment</h2>
        <section class="grid grid-cols-2 gap-2.5" aria-label="L’élevage en ce moment">
          <a routerLink="/oeufs" class="stat !bg-shell"><span class="stat-value">{{ fmt.number(t.kpis.eggsInStock) }}</span><span class="stat-label">œufs en stock</span></a>
          <a routerLink="/couveuses" class="stat !bg-hatchery"><span class="stat-value">{{ fmt.number(t.kpis.freePlaces) }}</span><span class="stat-label">places libres</span></a>
          <a routerLink="/lots" class="stat"><span class="stat-value">{{ fmt.number(t.kpis.chicks) }}</span><span class="stat-label">poussins</span></a>
          <a routerLink="/argent" class="stat"><span class="stat-value !text-[23px]">{{ fmt.money(t.kpis.toCollectMinor) }}</span><span class="stat-label">à encaisser</span></a>
        </section>

        <h2 class="section-title">L’équipe aujourd’hui <a routerLink="/activite" class="-my-3 py-3 font-sans text-[16px] font-bold text-action no-underline">Tout voir</a></h2>
        @if (t.activity.length) {
          <ul class="flex flex-col gap-1 px-1">
            @for (a of t.activity; track a.id) {
              <li><a [routerLink]="a.route ?? '/activite'" class="flex min-h-11 items-center gap-2.5 text-[15px] text-text no-underline">
                <gg-avatar [name]="a.actor.name" [size]="28" />
                <span class="min-w-0 flex-1"><b class="text-ink">{{ a.actor.name }}</b> {{ a.action }}, {{ fmt.time(a.at) }}</span>
              </a></li>
            }
          </ul>
        } @else { <p class="hint px-1">Aucune saisie pour l’instant. Elles apparaîtront ici avec leur auteur.</p> }
      }
    </div>
  `,
})
export class TodayPage {
  protected readonly fmt = inject(Format);
  protected readonly tasks = TASKS;
  protected readonly maxEggs = MAX_EGGS;
  private readonly from = computed(() => this.fmt.today());
  protected readonly q = query<TodaySummary>(() => ['today', this.from()], () => '/today', () => ({ from: this.from() }));

  /** Les tâches en retard passent devant ; l'ordre de l'API est gardé pour le reste. */
  private readonly ordered = computed(() => {
    const list = this.q.data()?.tasks ?? [];
    return [...list.filter((t) => t.status === 'LATE'), ...list.filter((t) => t.status !== 'LATE')];
  });
  protected readonly first = computed(() => this.ordered()[0] ?? null);
  protected readonly next = computed(() => this.ordered().slice(1));
  protected readonly total = computed(() => (this.q.data()?.doneCount ?? 0) + this.ordered().length);
  protected readonly eggs = computed(() => Array.from({ length: this.total() }, (_, i) => i < (this.q.data()?.doneCount ?? 0)));
  protected readonly title = computed(() => {
    if (!this.q.data()) return 'Aujourd’hui';
    const n = this.ordered().length;
    return n === 0 ? 'Tout est fait' : n === 1 ? '1 chose à faire' : `${n} choses à faire`;
  });
  protected readonly dateLabel = computed(() => this.fmt.day(this.q.data()?.date ?? this.fmt.today(), { relative: false, weekday: true }));

  path(route: string) {
    return route.split('?')[0];
  }
  params(route: string) {
    const q = route.split('?')[1];
    return q ? Object.fromEntries(new URLSearchParams(q)) : {};
  }
}
