import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MoneySummary, TaskKind, TodaySummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Avatar, Bell, Icon, Segmented, StateView, SyncIndicator, type IconName } from '../../../shared/ui';

const TASK_ICON: Record<TaskKind, IconName> = {
  LAYING: 'egg', CANDLING: 'candle', HATCH: 'eggCracked', TRANSFER: 'chick', CLOSE: 'flag', TURNING: 'turn', DELIVERY: 'truck',
  VACCINATION: 'syringe', RECURRING_EXPENSE: 'cash', FILL_INCUBATOR: 'incubator',
};

@Component({
  selector: 'gg-today',
  imports: [RouterLink, Icon, Avatar, StateView, SyncIndicator, Bell, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="flex items-center gap-2 pb-3 pt-[max(14px,env(safe-area-inset-top))]">
        <a routerLink="/plus" class="mr-1 rounded-full ring-2 ring-brand-tint ring-offset-2 ring-offset-canvas" aria-label="Menu et compte"><gg-avatar [name]="session.me()?.user?.fullName ?? '?'" [size]="46" /></a>
        <div class="min-w-0 flex-1">
          <p class="text-[13px] font-medium text-detail first-letter:uppercase">{{ dateLabel() }}</p>
          <h1 class="truncate text-[22px] font-extrabold leading-tight">{{ greeting() }}, {{ session.firstName() }}</h1>
        </div>
        <gg-sync /><gg-bell />
      </header>

      <div class="mt-3"><gg-segmented [options]="periodOptions" [(value)]="period" label="Période de l’accueil" /></div>
      @if (money.data(); as m) {
        <a routerLink="/argent" class="hero mt-3 block no-underline" [class.hero-neutral]="m.balanceMinor < 0" aria-label="Voir les finances">
          <div class="flex items-center justify-between"><p class="hero-label">{{ balanceLabel() }}</p><gg-icon name="chevron" [size]="18" color="var(--color-detail)" /></div>
          <p class="hero-value mt-1" [class.text-bad]="m.balanceMinor < 0">{{ m.balanceMinor > 0 ? '+' : '' }}{{ fmt.amount(m.balanceMinor) }} <span class="text-[15px] font-semibold text-detail">{{ currency() }}</span></p>
          <div class="mt-4 grid grid-cols-2 border-t border-brand-line pt-3">
            <div><p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-income"></span>Revenus</p><p class="font-display tnum text-[19px] font-bold">{{ fmt.amount(m.receivedMinor) }}</p></div>
            <div class="border-l border-brand-line pl-4"><p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-expense"></span>Dépenses</p><p class="font-display tnum text-[19px] font-bold">{{ fmt.amount(m.spentMinor) }}</p></div>
          </div>
        </a>
      } @else if (money.isError()) {
        <gg-state kind="error" message="Impossible de charger le solde."><button retry class="btn btn-outline" (click)="money.refetch()">Réessayer</button></gg-state>
      }

      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (q.isError() && !q.data()) { <gg-state kind="error" [offline]="true"><button retry class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state> }
      @else if (q.data(); as t) {
        @if (t.kpis.toCollectMinor > 0) {
          <a routerLink="/argent" class="card mt-3 flex items-center gap-3 no-underline">
            <span class="tile !bg-tile !text-ink-2"><gg-icon name="wallet" [size]="22" /></span>
            <span class="min-w-0 flex-1"><b class="block text-[16px]">{{ fmt.money(t.kpis.toCollectMinor) }} à encaisser</b><span class="text-[13px] text-detail">Ce que vos clients vous doivent</span></span>
            <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
          </a>
        }

        @for (a of t.urgent; track a.id) {
          <a [routerLink]="a.route" class="alert mt-3 items-center no-underline" [class.alert-bad]="a.severity === 'CRITICAL'" [class.alert-soon]="a.severity !== 'CRITICAL'">
            <span class="tile !size-10 !bg-white/80" [style.color]="a.severity === 'CRITICAL' ? 'var(--color-bad)' : 'var(--color-soon)'"><gg-icon name="warning" [size]="20" /></span>
            <span class="min-w-0 flex-1 font-semibold">{{ a.title }}</span>
            <gg-icon name="chevron" [size]="20" />
          </a>
        }

        <h2 class="section-title">Production sur la période</h2>
        @if (productionTotals(); as totals) {
          <section class="grid grid-cols-2 gap-2.5" aria-label="Production sur la période">
            <a routerLink="/oeufs" class="kpi"><span class="kpi-value">{{ fmt.number(totals.eggs) }}</span><span class="kpi-label">Œufs collectés</span></a>
            <a routerLink="/ventes" class="kpi"><span class="kpi-value">{{ fmt.number(totals.birdsSold) }}</span><span class="kpi-label">Sujets livrés</span></a>
          </section>
        } @else if (production.isError()) {
          <gg-state kind="error" message="Impossible de charger la production."><button retry class="btn btn-outline" (click)="production.refetch()">Réessayer</button></gg-state>
        } @else { <gg-state kind="loading" /> }

        <h2 class="section-title">Stock actuel <a routerLink="/oeufs" class="font-sans text-[14px] font-semibold text-brand-text no-underline">Détails →</a></h2>
        <section class="grid grid-cols-3 gap-2.5" aria-label="Stock actuel et places disponibles">
          <a routerLink="/oeufs" class="kpi !gap-3 !pb-4"><span class="tile !size-10"><gg-icon name="egg" [size]="24" /></span><span class="kpi-value">{{ fmt.number(t.kpis.eggsInStock) }}</span><span class="kpi-label">Œufs</span></a>
          <a routerLink="/couveuses" class="kpi !gap-3 !pb-4"><span class="tile !size-10"><gg-icon name="incubator" [size]="22" /></span><span class="kpi-value">{{ fmt.number(t.kpis.freePlaces) }}</span><span class="kpi-label">Places libres</span></a>
          <a routerLink="/lots" class="kpi !gap-3 !pb-4"><span class="tile !size-10"><gg-icon name="chick" [size]="24" /></span><span class="kpi-value">{{ fmt.number(t.kpis.chicks) }}</span><span class="kpi-label">Poussins</span></a>
        </section>

        <h2 class="section-title">À faire aujourd’hui</h2>
        @if (t.doneCount + t.tasks.length > 0) {
          <div class="mb-3 flex items-center gap-3">
            <div class="gauge flex-1"><span [style.width.%]="t.tasks.length === 0 ? 100 : (t.doneCount / (t.doneCount + t.tasks.length)) * 100" class="!bg-good"></span></div>
            <span class="tnum text-[13px] font-semibold text-detail">{{ t.doneCount }}/{{ t.doneCount + t.tasks.length }}</span>
          </div>
        }
        @if (t.tasks.length) {
          <div class="card-flush">
            @for (task of t.tasks; track task.id) {
              <a [routerLink]="path(task.route)" [queryParams]="params(task.route)" class="row">
                <span class="row-icon"><gg-icon [name]="icon(task.kind)" [size]="22" /></span>
                <span class="row-main"><span class="row-title block">{{ task.label }}</span>@if (task.detail && task.kind !== ‘LAYING’) { <span class="row-sub block">{{ task.detail }}</span> }</span>
                @if (task.status === ‘LATE’) { <span class="badge badge-bad">Retard</span> }
                @else if (task.time) { <span class="badge tnum">{{ task.time }}</span> }
                @else if (task.kind === ‘LAYING’) { <span class="badge tnum">{{ task.detail }}</span> }
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
        } @else {
          <div class="alert alert-good items-center gap-3"><gg-icon name="check" [size]="22" /><span class="font-semibold">Tout est fait pour aujourd’hui !</span></div>
        }

        <h2 class="section-title">Accès rapide</h2>
        <nav class="grid grid-cols-4 gap-2" aria-label="Accès rapide">
          @for (l of shortcuts; track l.path) {
            <a [routerLink]="l.path" class="flex flex-col items-center gap-2 rounded-[var(--radius-card)] bg-white px-1 py-3.5 text-center text-[12px] font-medium leading-tight text-ink-2 no-underline shadow-[var(--shadow-card)] transition-all duration-150 hover:shadow-[var(--shadow-card-hover)] hover:-translate-y-0.5 active:translate-y-0">
              <span class="tile !size-10"><gg-icon [name]="l.icon" [size]="22" /></span>{{ l.label }}
            </a>
          }
        </nav>

        <h2 class="section-title">Activité sur la période <a routerLink="/activite" class="font-sans text-[14px] font-semibold text-brand-text">Tout voir</a></h2>
        @if (t.activity.length) {
          <div class="card-flush">
            @for (a of t.activity; track a.id) {
              <a [routerLink]="a.route ?? '/activite'" class="row !min-h-14">
                <gg-avatar [name]="a.actor.name" [size]="36" />
                <span class="row-main text-[15px]"><b class="font-semibold">{{ a.actor.name }}</b> {{ a.action }}</span>
                <span class="tnum text-[13px] text-detail">{{ fmt.when(a.at) }}</span>
              </a>
            }
          </div>
        } @else {
          <gg-state title="Aucune activité sur la période" message="Chaque saisie de l’équipe apparaîtra ici avec son auteur." icon="activity" />
        }
      }
    </div>
  `,
})
export class TodayPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly period = signal<string | null>('day');
  protected readonly periodOptions = [
    { value: 'day', label: 'Jour' }, { value: 'month', label: 'Mois' },
    { value: 'year', label: 'Année' }, { value: 'all', label: 'Tout' },
  ];
  private readonly today = computed(() => this.fmt.today());
  private readonly periodKey = computed(() => {
    const today = this.today();
    switch (this.period()) {
      case 'month': return today.slice(0, 7);
      case 'year': return today.slice(0, 4);
      case 'all': return 'all';
      default: return today;
    }
  });
  private readonly periodStart = computed(() => {
    const key = this.periodKey();
    if (key === 'all') return '0001-01-01';
    if (key.length === 4) return key + '-01-01';
    return key.length === 7 ? key + '-01' : key;
  });
  protected readonly q = query<TodaySummary>(() => ['today', this.periodStart()], () => '/today', () => ({ from: this.periodStart() }));
  protected readonly money = query<MoneySummary>(() => ['money', this.periodKey()], () => '/money/summary', () => ({ month: this.periodKey() }));
  protected readonly production = query<{ byBreed: Array<{ eggs: number; birdsSold: number }> }>(
    () => ['reports', this.periodStart(), this.today()], () => '/reports/overview',
    () => ({ from: this.periodStart(), to: this.today() }),
  );
  protected readonly productionTotals = computed(() => this.production.data()?.byBreed.reduce((totals, breed) => ({
    eggs: totals.eggs + breed.eggs, birdsSold: totals.birdsSold + breed.birdsSold,
  }), { eggs: 0, birdsSold: 0 }));
  protected readonly balanceLabel = computed(() => {
    switch (this.period()) {
      case 'month': return 'Solde du mois';
      case 'year': return 'Solde de l’année';
      case 'all': return 'Solde depuis le début';
      default: return 'Solde du jour';
    }
  });
  protected readonly currency = computed(() => this.fmt.currency().displaySymbol || this.fmt.currency().code);
  protected readonly shortcuts: Array<{ path: string; label: string; icon: IconName }> = [
    { path: '/argent', label: 'Finances', icon: 'wallet' },
    { path: '/ventes', label: 'Ventes', icon: 'tag' },
    { path: '/clients', label: 'Clients', icon: 'users' },
    { path: '/stocks', label: 'Stocks', icon: 'box' },
    { path: '/sante', label: 'Santé', icon: 'heart' },
    { path: '/bilans', label: 'Bilans', icon: 'chart' },
    { path: '/reproducteurs', label: 'Animaux', icon: 'hen' },
    { path: '/parametres', label: 'Réglages', icon: 'settings' },
  ];
  protected readonly dateLabel = computed(() => this.fmt.day(this.q.data()?.date ?? this.fmt.today(), { relative: false, weekday: true }));
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  });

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
