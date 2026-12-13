import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TaskKind, TodaySummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Avatar, Bell, Icon, StateView, SyncIndicator, type IconName } from '../../../shared/ui';

const TASK_ICON: Record<TaskKind, IconName> = {
  LAYING: 'egg', CANDLING: 'candle', HATCH: 'eggCracked', TRANSFER: 'chick', CLOSE: 'flag', TURNING: 'turn', DELIVERY: 'truck',
  VACCINATION: 'syringe', RECURRING_EXPENSE: 'cash', FILL_INCUBATOR: 'incubator',
};

@Component({
  selector: 'gg-today',
  imports: [RouterLink, Icon, Avatar, StateView, SyncIndicator, Bell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="flex items-start gap-1 pb-2 pt-[max(16px,env(safe-area-inset-top))]">
        <div class="flex-1 pl-1">
          <p class="text-[15px] text-detail">{{ dateLabel() }}</p>
          <h1 class="text-[24px] font-semibold">Bonjour {{ session.firstName() }}</h1>
        </div>
        <gg-sync /><gg-bell />
      </header>

      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (q.isError() && !q.data()) { <gg-state kind="error" [offline]="true"><button retry class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state> }
      @else if (q.data(); as t) {
        <section class="mt-3 grid grid-cols-2 gap-3" aria-label="Chiffres du jour">
          <a routerLink="/oeufs" class="kpi"><gg-icon name="egg" [size]="22" color="var(--color-text)" /><span class="kpi-value">{{ fmt.number(t.kpis.eggsInStock) }}</span><span class="kpi-label">Œufs</span></a>
          <a routerLink="/couveuses" class="kpi"><gg-icon name="incubator" [size]="22" color="var(--color-text)" /><span class="kpi-value">{{ fmt.number(t.kpis.freePlaces) }}</span><span class="kpi-label">Places libres</span></a>
          <a routerLink="/lots" class="kpi"><gg-icon name="chick" [size]="22" color="var(--color-text)" /><span class="kpi-value">{{ fmt.number(t.kpis.chicks) }}</span><span class="kpi-label">Poussins</span></a>
          <a routerLink="/argent" class="kpi"><gg-icon name="cash" [size]="22" color="var(--color-text)" /><span class="kpi-value">{{ fmt.amount(t.kpis.toCollectMinor) }}</span><span class="kpi-label">À encaisser</span></a>
        </section>

        @if (t.urgent.length) {
          <h2 class="section-title">Urgent</h2>
          <div class="card-flush">
            @for (a of t.urgent; track a.id) {
              <a [routerLink]="a.route" class="row" [style.background]="a.severity === 'CRITICAL' ? 'var(--color-bad-tint)' : 'var(--color-soon-tint)'">
                <span class="row-icon !bg-white/70"><gg-icon name="warning" [color]="a.severity === 'CRITICAL' ? 'var(--color-bad)' : 'var(--color-soon)'" /></span>
                <span class="row-main row-title" [style.color]="a.severity === 'CRITICAL' ? 'var(--color-bad)' : 'var(--color-soon)'">{{ a.title }}</span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
        }

        <h2 class="section-title">À faire aujourd’hui <small>{{ t.doneCount }} {{ t.doneCount > 1 ? 'faits' : 'fait' }} sur {{ t.doneCount + t.tasks.length }}</small></h2>
        @if (t.tasks.length) {
          <div class="card-flush">
            @for (task of t.tasks; track task.id) {
              <a [routerLink]="path(task.route)" [queryParams]="params(task.route)" class="row">
                <span class="row-icon"><gg-icon [name]="icon(task.kind)" /></span>
                <span class="row-main"><span class="row-title block">{{ task.label }}</span>@if (task.detail && task.kind !== 'LAYING') { <span class="row-sub block">{{ task.detail }}</span> }</span>
                @if (task.status === 'LATE') { <span class="badge badge-bad">Retard</span> }
                @else if (task.time) { <span class="badge tnum">{{ task.time }}</span> }
                @else if (task.kind === 'LAYING') { <span class="badge tnum">{{ task.detail }}</span> }
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
        } @else {
          <div class="card flex items-center gap-3 text-good"><gg-icon name="check" /><span class="font-medium">Tout est fait pour aujourd’hui.</span></div>
        }

        <h2 class="section-title">Activité <a routerLink="/activite" class="text-[15px] font-semibold text-action">Tout voir</a></h2>
        @if (t.activity.length) {
          <div class="card-flush">
            @for (a of t.activity; track a.id) {
              <a [routerLink]="a.route ?? '/activite'" class="row !min-h-14">
                <gg-avatar [name]="a.actor.name" />
                <span class="row-main text-[15px]"><b class="font-medium">{{ a.actor.name }}</b> {{ a.action }}</span>
                <span class="tnum text-[14px] text-detail">{{ fmt.when(a.at) }}</span>
              </a>
            }
          </div>
        } @else {
          <gg-state title="Pas encore d’activité" message="Chaque saisie de l’équipe apparaîtra ici avec son auteur." icon="activity" />
        }
      }
    </div>
  `,
})
export class TodayPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly q = query<TodaySummary>(() => ['today'], () => '/today');
  protected readonly dateLabel = computed(() => this.fmt.day(this.q.data()?.date ?? this.fmt.today(), { relative: false, weekday: true }));

  icon(k: TaskKind): IconName {
    return TASK_ICON[k] ?? 'list';
  }
  path(route: string) {
    return route.split('?')[0];
  }
  params(route: string) {
    const q = route.split('?')[1];
    return q ? Object.fromEntries(new URLSearchParams(q)) : {};
  }
}
