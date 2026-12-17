import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import { command, pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, Segmented, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

type PastItem = { kind: 'episode' | 'vaccination'; id: string; label: string; date: string; by?: string };

@Component({
  selector: 'gg-health',
  imports: [Pager, RouterLink, Icon, PageHeader, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Santé" />
    <div class="page">
      @if (session.canWrite()) { <a routerLink="/sante/episodes/nouveau" class="btn btn-outline w-full"><gg-icon name="warning" [size]="20" />Signaler un problème</a> }

      <h2 class="section-title">Vaccins</h2>
      @if (vaccinations.isPending()) { <gg-state kind="loading" /> } @else if (todo().length) {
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

      <gg-pager [page]="vaccinations.page" [hasNext]="vaccinations.hasNext()" [busy]="vaccinations.isPending()" />
      <h2 class="section-title">Problèmes en cours</h2>
      @if (episodes.isPending()) { <gg-state kind="loading" /> } @else if (ongoing().length) {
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

      <gg-pager [page]="episodes.page" [hasNext]="episodes.hasNext()" [busy]="episodes.isPending()" />
      <h2 class="section-title">Déjà faits</h2>
      <div class="mb-3"><gg-segmented [(value)]="historyType" [options]="historyOptions" label="Historique de santé" /></div>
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
      </div>
      <gg-pager [page]="pastQuery().page" [hasNext]="pastQuery().hasNext()" [busy]="pastQuery().isPending()" />
    </div>
  `,
})
export class HealthPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly historyType = signal<string | null>('episode');
  protected readonly historyOptions = [{ value: 'episode', label: 'Problèmes' }, { value: 'vaccination', label: 'Vaccins' }];
  protected readonly vaccinations = pagedQuery<Vaccination>(() => ['vaccinations'], () => '/vaccinations', () => ({ state: 'open' }));
  protected readonly episodes = pagedQuery<HealthEpisode>(() => ['episodes'], () => '/health/episodes', () => ({ state: 'open' }));
  protected readonly closedEpisodes = pagedQuery<HealthEpisode>(() => ['episodes'], () => '/health/episodes', () => ({ state: 'done' }));
  protected readonly doneVaccinations = pagedQuery<Vaccination>(() => ['vaccinations'], () => '/vaccinations', () => ({ state: 'done' }));
  protected readonly pastQuery = computed(() => this.historyType() === 'episode' ? this.closedEpisodes : this.doneVaccinations);
  protected readonly todo = computed(() => this.vaccinations.data() ?? []);
  protected readonly ongoing = computed(() => this.episodes.data() ?? []);
  protected readonly pastVisible = computed((): PastItem[] => this.historyType() === 'episode'
    ? (this.closedEpisodes.data() ?? []).flatMap((e) => e.endedOn ? [{
        kind: 'episode', id: e.id, label: e.target.label + (e.suspicion ? ' · ' + e.suspicion : ''), date: e.endedOn,
      }] : [])
    : (this.doneVaccinations.data() ?? []).flatMap((v) => v.doneOn ? [{
        kind: 'vaccination', id: v.id, label: v.vaccine + ' · ' + v.lotCode, date: v.doneOn, by: v.doneBy?.name,
      }] : []));
  protected readonly soon = computed(() => { const d = new Date(`${this.fmt.today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); });
  protected readonly done = command((api, id: string) => api.post(`/vaccinations/${id}/done`, { date: this.fmt.today() }), { success: () => 'Vaccin note' });
}
