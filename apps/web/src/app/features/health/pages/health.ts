import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { command, pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { DateField, Icon, PageHeader, Segmented, Sheet, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

type PastItem = { kind: 'episode' | 'vaccination'; id: string; label: string; date: string; by?: string };

@Component({
  selector: 'gg-health',
  imports: [DateField, Icon, PageHeader, Pager, RouterLink, Segmented, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.health')" />
    <div class="page !pb-40">
      <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
        <span class="tile"><gg-icon [name]="ongoing().length ? 'warning' : 'heart'" [size]="22" /></span>
        <span><b class="block text-[18px] leading-tight">{{ episodes.isPending() ? tr('common.health') : ongoing().length ? tr('pages.health.ongoing', { count: ongoing().length }) : tr('pages.health.allGood') }}</b><span class="text-[14px] text-mint">{{ todo().length ? tr('pages.health.todo', { count: todo().length }) : tr('pages.health.noVaccine') }}</span></span>
      </section>

      @if (ongoing().length) {
      <h2 class="section-title">{{ tr('pages.health.ongoingTitle') }}</h2>
      
        <div class="card-flush">
          @for (e of ongoing(); track e.id) {
            <a [routerLink]="['/sante/episodes', e.id]" class="row">
              <span class="tile"><gg-icon name="heart" [size]="21" [badge]="e.severe ? 'bad' : 'warn'" /></span>
              <span class="row-main"><span class="row-title block">{{ e.suspicion ?? serverText(e.symptoms[0] ?? '') }}, {{ serverText(e.target.label) }}</span><span class="row-sub block">{{ tr('pages.health.since', { date: fmt.day(e.startedOn, { relative: false }), deaths: e.deaths ? tr('pages.health.deathsPart', { deaths: e.deaths }) : '' }) }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>

      <gg-pager [page]="episodes.page" [hasNext]="episodes.hasNext()" [busy]="episodes.isPending()" />
      }
      <h2 class="section-title">{{ tr('pages.health.vaccinesTodo') }}</h2>
      @if (vaccinations.isPending()) { <gg-state kind="loading" /> } @else if (todo().length) {
        <div class="card-flush">
          @for (v of todo(); track v.id) {
            <div class="row">
              <span class="tile"><gg-icon name="syringe" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ v.vaccine }}</span><span class="row-sub block" [class.!text-bad]="v.dueOn < fmt.today()">{{ v.lotCode }}, {{ v.dueOn < fmt.today() ? tr('pages.health.lateSince', { date: fmt.day(v.dueOn, { relative: false }) }) : tr('pages.health.plannedOn', { date: fmt.day(v.dueOn) }) }}</span></span>
              @if (session.canWrite() && v.dueOn <= soon()) { <button type="button" class="btn-solid" [attr.aria-label]="tr('pages.health.markVaccine', { vaccine: v.vaccine, lotCode: v.lotCode })" (click)="ask(v)">{{ tr('pages.health.done') }}</button> }
            </div>
          }
        </div>
      } @else { <p class="px-1 text-text">{{ tr('common.noneCount') }}</p> }

      <gg-pager [page]="vaccinations.page" [hasNext]="vaccinations.hasNext()" [busy]="vaccinations.isPending()" />
      <h2 class="section-title">{{ tr('pages.health.past') }}</h2>
      <div class="mb-3"><gg-segmented [(value)]="historyType" [options]="historyOptions" [label]="tr('pages.health.history')" /></div>
      <div class="card-flush">
        @for (item of pastVisible(); track item.id) {
          @if (item.kind === 'episode') {
            <a [routerLink]="['/sante/episodes', item.id]" class="row">
              <span class="tile"><gg-icon name="heart" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ item.label }}</span><span class="row-sub block">{{ tr('pages.health.endedOn', { date: fmt.day(item.date) }) }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          } @else {
            <div class="row"><span class="tile"><gg-icon name="syringe" [size]="21" /></span><span class="row-main"><span class="row-title block">{{ item.label }}</span><span class="row-sub block">{{ tr('pages.health.dateBy', { date: fmt.day(item.date), by: item.by }) }}</span></span></div>
          }
        } @empty { <p class="p-4 text-detail">{{ tr('common.noneCount') }}</p> }
      </div>
      <gg-pager [page]="pastQuery().page" [hasNext]="pastQuery().hasNext()" [busy]="pastQuery().isPending()" />
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><a routerLink="/sante/episodes/nouveau" class="btn btn-primary">{{ tr('common.reportProblem') }}</a></div> }
    <gg-sheet [open]="given() !== null" (openChange)="!$event && given.set(null)" [title]="tr('pages.health.vaccineTitle', { vaccine: (given()?.vaccine ?? '') })">
      <gg-date-field [label]="tr('pages.health.doneOn')" [(value)]="givenOn" [max]="fmt.today()" />
      <button type="button" class="btn btn-primary mt-4" [disabled]="done.isPending()" (click)="confirm()">{{ tr('pages.health.vaccineDone') }}</button>
    </gg-sheet>
  `,
})
export class HealthPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly historyType = signal<string | null>('episode');
  protected readonly historyOptions = [{ value: 'episode', label: tr('pages.health.problems') }, { value: 'vaccination', label: tr('pages.health.vaccines') }];
  protected readonly vaccinations = pagedQuery<Vaccination>(() => ['vaccinations'], () => '/vaccinations', () => ({ state: 'open' }));
  protected readonly episodes = pagedQuery<HealthEpisode>(() => ['episodes'], () => '/health/episodes', () => ({ state: 'open' }));
  protected readonly closedEpisodes = pagedQuery<HealthEpisode>(() => ['episodes'], () => '/health/episodes', () => ({ state: 'done' }));
  protected readonly doneVaccinations = pagedQuery<Vaccination>(() => ['vaccinations'], () => '/vaccinations', () => ({ state: 'done' }));
  protected readonly pastQuery = computed(() => this.historyType() === 'episode' ? this.closedEpisodes : this.doneVaccinations);
  protected readonly todo = computed(() => this.vaccinations.data() ?? []);
  protected readonly ongoing = computed(() => this.episodes.data() ?? []);
  protected readonly pastVisible = computed((): PastItem[] => this.historyType() === 'episode'
    ? (this.closedEpisodes.data() ?? []).flatMap((e) => e.endedOn ? [{
        kind: 'episode', id: e.id, label: serverText(e.target.label) + (e.suspicion ? ' · ' + e.suspicion : ''), date: e.endedOn,
      }] : [])
    : (this.doneVaccinations.data() ?? []).flatMap((v) => v.doneOn ? [{
        kind: 'vaccination', id: v.id, label: v.vaccine + ' · ' + v.lotCode, date: v.doneOn, by: v.doneBy?.name,
      }] : []));
  protected readonly soon = computed(() => { const d = new Date(`${this.fmt.today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); });
  protected readonly given = signal<Vaccination | null>(null);
  protected readonly givenOn = signal<LocalDate>(this.fmt.today());
  protected readonly done = command((api, x: { id: string; date: LocalDate }) => api.post(`/vaccinations/${x.id}/done`, { date: x.date }), { success: () => tr('pages.health.vaccineSaved') });

  protected ask(v: Vaccination) {
    this.givenOn.set(this.fmt.today());
    this.given.set(v);
  }

  protected confirm() {
    const v = this.given();
    if (v) this.done.mutate({ id: v.id, date: this.givenOn() }, { onSuccess: () => this.given.set(null) });
  }
}
