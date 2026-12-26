import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TaskKind, TodaySummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Art, Avatar, Bell, Icon, MenuLink, Scene, StateView, SyncIndicator, type ArtName, type IconName } from '../../../shared/ui';
import { buildSlides } from '../data-access/slides';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

/** Pictogramme (et dessin s'il existe) de chaque tâche. */
const TASKS: Record<TaskKind, { icon: IconName; art?: ArtName }> = {
  LAYING: { icon: 'egg', art: 'egg' },
  CANDLING: { icon: 'candle', art: 'candling' },
  HATCH: { icon: 'eggCracked', art: 'chick' },
  TRANSFER: { icon: 'chick', art: 'chick' },
  CLOSE: { icon: 'flag' },
  TURNING: { icon: 'turn', art: 'turning' },
  DELIVERY: { icon: 'truck', art: 'truck' },
  VACCINATION: { icon: 'syringe' },
  RECURRING_EXPENSE: { icon: 'cash' },
  FILL_INCUBATOR: { icon: 'incubator', art: 'egg' },
};

/** Les saisies de la journée, la plus fréquente d'abord. */
const entries = (): Array<{ path: string; label: string; icon: IconName; art?: ArtName }> => [
  { path: '/oeufs/ponte', label: tr('common.laying'), icon: 'egg', art: 'egg' },
  { path: '/ventes/commandes/nouvelle', label: tr('common.order'), icon: 'calendar' },
  { path: '/argent/depense', label: tr('common.expense'), icon: 'wallet' },
  { path: '/lots/deces', label: tr('common.death'), icon: 'minus' },
  { path: '/sante/episodes/nouveau', label: tr('common.health'), icon: 'heart' },
];

/** Au-delà, une rangée d'œufs ne tient plus dans la carte. */
const MAX_EGGS = 8;
/** Temps de lecture d'une carte avant de passer à la suivante. */
const SLIDE_MS = 30_000;

/** Accueil (UC-14) : d'abord quoi faire maintenant, puis les saisies, le reste des tâches et l'état de l'élevage. */
@Component({
  selector: 'gg-today',
  imports: [RouterLink, Art, Avatar, Bell, Icon, MenuLink, Scene, StateView, SyncIndicator],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .deck { position: relative; height: 270px; margin-top: 20px; color: #fff; }
    .deck-top { position: absolute; inset: 0 0 auto; height: 206px; overflow: hidden; border-radius: 30px 30px 30px 0; background: var(--color-deep); }
    .deck-tab { position: absolute; inset-inline-start: 0; bottom: 0; width: calc(100% - 152px); height: 80px; border-radius: 0 0 30px 30px; background: var(--color-deep); }
    /* Encoche : le raccord arrondi entre la carte et sa languette, où se loge le bouton. */
    .deck-tab::after { content: ''; position: absolute; inset-inline-start: 100%; top: 16px; width: 26px; height: 26px; background: radial-gradient(circle at 100% 100%, transparent 25.5px, var(--color-deep) 26px); }
    :host-context([dir='rtl']) .deck-scene { mask-image: linear-gradient(270deg, transparent 47%, #000 56%); }
    :host-context([dir='rtl']) .deck-top { border-radius: 30px 30px 0 30px; }
    :host-context([dir='rtl']) .deck-tab::after { transform: scaleX(-1); }
    .deck-scene { position: absolute; inset: 0; height: 206px; mask-image: linear-gradient(90deg, transparent 47%, #000 56%); }
    .deck-text { position: absolute; inset-inline-start: 0; top: 0; width: 178px; padding-block-start: 20px; padding-inline-start: 20px; animation: var(--animate-page); }
    .deck-go { position: absolute; inset-inline-end: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 9px; width: 142px; height: 54px; border-radius: 27px; background: var(--color-deep); color: #fff; font-size: 16px; font-weight: 700; text-decoration: none; }
    .deck-go:hover { background: var(--color-action-hover); }
    .dot { display: flex; align-items: center; height: 44px; padding: 0 4px; border: 0; background: transparent; }
    .dot > i { display: block; width: 8px; height: 8px; border-radius: 4px; background: #b4ccbe; transition: width 300ms, background 300ms; }
    .dot[aria-current] > i { width: 26px; background: var(--color-deep); }
  `,
  template: `
    <header class="relative z-10 mx-auto flex max-w-[560px] items-center gap-2.5 px-6 pt-[max(28px,env(safe-area-inset-top))]">
      <img src="brand/mark-deep.png" width="30" height="33" alt="" class="h-[33px] w-[30px]" />
      <p class="min-w-0 flex-1 truncate text-[16px] font-bold text-brand-text">{{ session.farm()?.name }}</p>
      @if (!outbox.online() || outbox.pending().length) { <gg-sync /> }
      <gg-bell /><gg-menu-link />
    </header>

    <div class="page">
      <h1 class="mt-5 text-[27px] font-bold leading-tight">{{ tr('pages.today.hello', { firstName: firstName() }) }}</h1>
      <p class="mt-1 text-text first-letter:uppercase">{{ dateLabel() }}{{ q.data() ? ', ' + todo() : '' }}</p>

      @if (q.isPending()) { <div class="mt-5"><gg-state kind="loading" /></div> }
      @else if (q.isError() && !q.data()) { <div class="mt-5"><gg-state kind="error" [offline]="true"><button retry class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button></gg-state></div> }
      @else if (q.data(); as t) {
        @if (slide(); as s) {
          <section class="deck" [attr.aria-label]="tr('pages.today.first')" [attr.aria-roledescription]="tr('pages.today.carousel')">
            <div class="deck-tab"></div>
            <div class="deck-top"><gg-scene name="home" class="deck-scene" [step]="s.scene" [loop]="true" (swiped)="turn($event)" /></div>
            @for (shown of [s]; track shown.id) {
              <div class="deck-text pointer-events-none">
                <span class="hero-tag" [class.hero-tag-late]="shown.tone === 'late'" [class.hero-tag-soon]="shown.tone === 'soon'"><gg-icon [name]="shown.icon" [size]="16" [stroke]="2.2" />{{ shown.tag }}</span>
                <h2 class="mt-3 line-clamp-3 text-[22px] font-bold leading-[1.18]">{{ shown.title }}</h2>
                @if (shown.sub) { <p class="mt-1 line-clamp-1 text-[14px] text-mint">{{ shown.sub }}</p> }
              </div>
            }
            @if (total() > 0) {
              <div class="absolute bottom-5 start-5 flex flex-col gap-[7px] text-[14px] font-semibold">
                <span class="tnum">{{ tr('pages.today.progress', { count: t.doneCount, total: total() }) }}</span>
                @if (total() <= maxEggs) {
                  <span class="flex gap-[3px]" aria-hidden="true">
                    @for (done of eggs(); track $index) {
                      <span class="egg-shape flex h-[21px] w-4 items-center justify-center border-[1.6px] border-[#93e3ab] pt-0.5 text-deep" [class.bg-[#93e3ab]]="done">@if (done) { <gg-icon name="check" [size]="10" [stroke]="3.4" /> }</span>
                    }
                  </span>
                }
              </div>
            }
            <a class="deck-go" [routerLink]="path(s.route)" [queryParams]="params(s.route)">{{ s.action }}<gg-icon name="send" [size]="20" [stroke]="2.3" /></a>
          </section>
          @if (slides().length > 1) {
            <div class="-mb-3.5 flex h-11 items-center justify-between">
              <span class="w-11"></span>
              <div class="flex">
                @for (d of slides(); track d.id; let i = $index) {
                  <button type="button" class="dot" [attr.aria-label]="tr('pages.today.card', { n: (i + 1), slides: slides().length, title: d.title })" [attr.aria-current]="i === index() ? 'true' : null" (click)="show(i)"><i></i></button>
                }
              </div>
              <button type="button" class="flex size-11 items-center justify-center rounded-full text-brand-text hover:bg-brand-tint" [attr.aria-label]="paused() ? tr('pages.today.play') : tr('pages.today.pause')" (click)="togglePause()"><gg-icon [name]="paused() ? 'play' : 'pause'" [size]="16" [stroke]="2.6" /></button>
            </div>
          }
        }

        @for (a of t.urgent; track a.id) {
          <a [routerLink]="a.route" class="alert mt-3 items-center no-underline" [class.alert-bad]="a.severity === 'CRITICAL'" [class.alert-soon]="a.severity !== 'CRITICAL'">
            <gg-icon name="warning" [size]="22" [stroke]="2.1" /><span class="min-w-0 flex-1 font-semibold">{{ serverText(a.title) }}</span><gg-icon name="chevron" [size]="18" />
          </a>
        }

        @if (session.canWrite()) {
          <h2 class="section-title">{{ tr('common.record') }}</h2>
          <nav class="grid grid-cols-[1fr_1.24fr_1.1fr_1fr_1fr] gap-[7px]" [attr.aria-label]="tr('common.record')">
            @for (e of entries; track e.path) {
              <a [routerLink]="e.path" class="action !text-[11.8px]"><span class="tile">@if (e.art) { <gg-art [name]="e.art" [size]="30" /> } @else { <gg-icon [name]="e.icon" [size]="22" [stroke]="2" /> }</span>{{ e.label }}</a>
            }
          </nav>
        }

        @if (next().length) {
          <h2 class="section-title">{{ tr('pages.today.then') }}</h2>
          <div class="card-flush">
            @for (task of next(); track task.id) {
              <a [routerLink]="path(task.route)" [queryParams]="params(task.route)" class="row">
                <span class="tile">@if (tasks[task.kind].art; as art) { <gg-art [name]="art" [size]="30" /> } @else { <gg-icon [name]="tasks[task.kind].icon" [size]="22" /> }</span>
                <span class="row-main"><span class="row-title block">{{ serverText(task.label) }}</span>@if (task.detail) { <span class="row-sub block">{{ serverText(task.detail) }}</span> }</span>
                @if (task.status === 'LATE') { <span class="badge badge-bad">{{ tr('common.late') }}</span> }
                @else if (task.time) { <span class="badge tnum">{{ task.time }}</span> }
                <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
              </a>
            }
          </div>
        }

        <h2 class="section-title">{{ tr('pages.today.now') }}</h2>
        <section class="grid grid-cols-2 gap-2.5" [attr.aria-label]="tr('pages.today.now')">
          <a routerLink="/oeufs" class="stat"><gg-art name="eggs" [size]="50" /><span class="stat-value">{{ fmt.number(t.kpis.eggsInStock) }}</span><span class="stat-label">{{ tr('pages.today.eggsInStock') }}</span></a>
          <a routerLink="/couveuses" class="stat"><gg-art name="incubator" [size]="50" /><span class="stat-value">{{ fmt.number(t.kpis.freePlaces) }}</span><span class="stat-label">{{ tr('pages.today.freePlaces') }}</span></a>
          <a routerLink="/lots" class="stat"><gg-art name="chicks" [size]="50" /><span class="stat-value">{{ fmt.number(t.kpis.chicks) }}</span><span class="stat-label">{{ tr('common.chicksPlain') }}</span></a>
          <a routerLink="/argent" class="stat"><gg-art name="cash" [size]="50" /><span class="stat-value !text-[19px]">{{ fmt.money(t.kpis.toCollectMinor) }}</span><span class="stat-label">{{ tr('common.toCollectWord') }}</span></a>
        </section>

        <h2 class="section-title">{{ tr('pages.today.teamToday') }} <a routerLink="/activite" class="-my-3 py-3 text-[14.5px] font-bold text-action no-underline">{{ tr('pages.today.seeAll') }}</a></h2>
        @if (t.activity.length) {
          <ul class="flex flex-col gap-1">
            @for (a of t.activity; track a.id) {
              <li><a [routerLink]="a.route ?? '/activite'" class="flex min-h-11 items-center gap-[11px] text-[14.5px] leading-snug text-text no-underline">
                <gg-avatar [name]="a.actor.name" [size]="34" />
                <span class="min-w-0 flex-1"><b class="text-ink">{{ a.actor.name }}</b> {{ serverText(a.action) }}</span>
                <time class="tnum text-[13px] font-semibold">{{ fmt.time(a.at) }}</time>
              </a></li>
            }
          </ul>
        } @else { <p class="hint">{{ tr('pages.today.noActivity') }}</p> }
      }
    </div>
  `,
})
export class TodayPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
  protected readonly tasks = TASKS;
  protected readonly entries = entries();
  protected readonly maxEggs = MAX_EGGS;
  private readonly from = computed(() => this.fmt.today());
  protected readonly q = query<TodaySummary>(() => ['today', this.from()], () => '/today', () => ({ from: this.from() }));

  /** Les tâches en retard passent devant ; l'ordre de l'API est gardé pour le reste. */
  private readonly ordered = computed(() => {
    const list = this.q.data()?.tasks ?? [];
    return [...list.filter((t) => t.status === 'LATE'), ...list.filter((t) => t.status !== 'LATE')];
  });
  protected readonly next = computed(() => this.ordered().slice(1));
  protected readonly total = computed(() => (this.q.data()?.doneCount ?? 0) + this.ordered().length);
  protected readonly eggs = computed(() => Array.from({ length: this.total() }, (_, i) => i < (this.q.data()?.doneCount ?? 0)));
  protected readonly todo = computed(() => {
    const n = this.ordered().length;
    return n ? tr('pages.today.tasks', { count: n }) : tr('pages.today.allDone');
  });
  protected readonly firstName = computed(() => this.session.firstName());
  protected readonly dateLabel = computed(() => this.fmt.day(this.q.data()?.date ?? this.fmt.today(), { relative: false, weekday: true }));

  protected readonly slides = computed(() => buildSlides(this.ordered(), this.q.data()?.kpis.toCollectMinor ?? 0, (m) => this.fmt.money(m)));
  private readonly chosen = signal<string | null>(null);
  /** Une carte peut disparaître quand sa tâche est faite : on revient alors à la première. */
  protected readonly index = computed(() => Math.max(0, this.slides().findIndex((s) => s.id === this.chosen())));
  protected readonly slide = computed(() => this.slides()[this.index()] ?? null);
  protected readonly paused = signal(matchMedia('(prefers-reduced-motion: reduce)').matches);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.restart();
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected show(i: number) {
    this.chosen.set(this.slides()[i]?.id ?? null);
    this.restart();
  }

  protected turn(by: 1 | -1) {
    const n = this.slides().length;
    if (n > 1) this.show((this.index() + by + n) % n);
  }

  protected togglePause() {
    this.paused.update((p) => !p);
    this.restart();
  }

  private restart() {
    clearInterval(this.timer);
    if (!this.paused()) this.timer = setInterval(() => { if (!document.hidden) this.turn(1); }, SLIDE_MS);
  }

  path(route: string) {
    return route.split('?')[0];
  }
  params(route: string) {
    const q = route.split('?')[1];
    return q ? Object.fromEntries(new URLSearchParams(q)) : {};
  }
}
