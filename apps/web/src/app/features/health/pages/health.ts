import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, StateView } from '../../../shared/ui';

type PastItem = { kind: 'episode' | 'vaccination'; id: string; label: string; date: string; by?: string };
const PAGE = 5;

@Component({
  selector: 'gg-health',
  imports: [RouterLink, Icon, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Santé" />
    <div class="page">
      @if (session.canWrite()) { <a routerLink="/sante/episodes/nouveau" class="btn btn-outline w-full"><gg-icon name="warning" [size]="20" />Signaler un problème</a> }

      <h2 class="section-title">Vaccins</h2>
      @if (todo().length) {
        <div class="card-flush">
          @for (v of todo(); track v.id) {
            <div class="row">
              <span class="row-icon"><gg-icon name="syringe" /></span>
              <span class="row-main"><span class="row-title block">{{ v.vaccine }} · {{ v.lotCode }}</span><span class="row-sub block" [class.!text-bad]="v.dueOn < fmt.today()">{{ v.dueOn < fmt.today() ? 'En retard depuis ' + fmt.day(v.dueOn, { relative: false }) : 'Prévu ' + fmt.day(v.dueOn) }}</span></span>
              @if (session.canWrite() && v.dueOn <= soon()) { <button class="btn btn-outline !min-h-11" (click)="done.mutate(v.id)">Fait</button> }
            </div>
          }
        </div>
      } @else { <gg-state title="Aucun vaccin à faire" icon="syringe" /> }

      <h2 class="section-title">Problèmes en cours</h2>
      @if (ongoing().length) {
        <div class="card-flush">
          @for (e of ongoing(); track e.id) {
            <a [routerLink]="['/sante/episodes', e.id]" class="row">
              <span class="row-icon"><gg-icon name="heart" [badge]="e.severe ? 'bad' : 'warn'" /></span>
              <span class="row-main"><span class="row-title block">{{ e.target.label }} · {{ e.suspicion ?? e.symptoms[0] }}</span><span class="row-sub block">En cours depuis {{ fmt.day(e.startedOn, { relative: false }) }}{{ e.deaths ? ' · ' + e.deaths + ' morts' : '' }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      } @else { <gg-state title="Aucun problème en cours" icon="heart" /> }

      <h2 class="section-title">Déjà faits</h2>
      <div class="card-flush">
        @for (item of pastVisible(); track item.id) {
          @if (item.kind === 'episode') {
            <a [routerLink]="['/sante/episodes', item.id]" class="row !min-h-14">
              <gg-icon name="heart" [badge]="'ok'" />
              <span class="row-main ml-2"><span class="block font-medium">{{ item.label }}</span><span class="row-sub block">Terminé {{ fmt.day(item.date) }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          } @else {
            <div class="row !min-h-14"><gg-icon name="check" color="var(--color-good)" /><span class="row-main ml-2"><span class="block font-medium">{{ item.label }}</span><span class="row-sub block">{{ fmt.day(item.date) }} · par {{ item.by }}</span></span></div>
          }
        } @empty { <p class="p-4 text-detail">Aucun</p> }
        @if (pastAll().length > PAGE) {
          <button type="button" class="row !min-h-12 w-full justify-center text-[14px] text-accent" (click)="showAll.set(!showAll())">
            {{ showAll() ? 'Voir moins' : 'Voir les ' + (pastAll().length - PAGE) + ' autres' }}
          </button>
        }
      </div>
    </div>
  `,
})
export class HealthPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly vaccinations = query<Vaccination[]>(() => ['vaccinations'], () => '/vaccinations');
  protected readonly episodes = query<HealthEpisode[]>(() => ['episodes'], () => '/health/episodes');
  protected readonly todo = computed(() => (this.vaccinations.data() ?? []).filter((v) => !v.doneOn));
  protected readonly ongoing = computed(() => (this.episodes.data() ?? []).filter((e) => e.status === 'ONGOING'));
  protected readonly showAll = signal(false);
  protected readonly PAGE = PAGE;
  protected readonly pastAll = computed((): PastItem[] => {
    const eps: PastItem[] = (this.episodes.data() ?? [])
      .filter((e) => e.status === 'CLOSED' && e.endedOn)
      .map((e) => ({ kind: 'episode', id: e.id, label: e.target.label + (e.suspicion ? ' · ' + e.suspicion : ''), date: e.endedOn! }));
    const vax: PastItem[] = (this.vaccinations.data() ?? [])
      .filter((v) => v.doneOn)
      .map((v) => ({ kind: 'vaccination', id: v.id, label: v.vaccine + ' · ' + v.lotCode, date: v.doneOn!, by: v.doneBy?.name }));
    return [...eps, ...vax].sort((a, b) => (a.date < b.date ? 1 : -1));
  });
  protected readonly pastVisible = computed(() => this.showAll() ? this.pastAll() : this.pastAll().slice(0, PAGE));
  protected readonly soon = computed(() => { const d = new Date(`${this.fmt.today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); });
  protected readonly done = command((api, id: string) => api.post(`/vaccinations/${id}/done`, { date: this.fmt.today() }), { success: () => 'Vaccin note' });
}
