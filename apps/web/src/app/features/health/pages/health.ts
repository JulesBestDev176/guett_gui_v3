import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HealthEpisode, Vaccination } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, StateView } from '../../../shared/ui';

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

      <h2 class="section-title">Problèmes</h2>
      @if (episodes.data()?.length) {
        <div class="card-flush">
          @for (e of episodes.data(); track e.id) {
            <a [routerLink]="['/sante/episodes', e.id]" class="row">
              <span class="row-icon"><gg-icon name="heart" [badge]="e.status === 'ONGOING' ? (e.severe ? 'bad' : 'warn') : 'ok'" /></span>
              <span class="row-main"><span class="row-title block">{{ e.target.label }} · {{ e.suspicion ?? e.symptoms[0] }}</span><span class="row-sub block">{{ e.status === 'ONGOING' ? 'En cours depuis ' + fmt.day(e.startedOn, { relative: false }) : 'Terminé ' + fmt.day(e.endedOn!) }}{{ e.deaths ? ' · ' + e.deaths + ' morts' : '' }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      } @else { <gg-state title="Aucun problème signalé" icon="heart" /> }

      <h2 class="section-title">Déjà faits</h2>
      <div class="card-flush">
        @for (v of past(); track v.id) {
          <div class="row !min-h-14 text-[15px]"><gg-icon name="check" color="var(--color-good)" /><span class="row-main">{{ v.vaccine }} · {{ v.lotCode }}<span class="row-sub block">{{ fmt.day(v.doneOn!) }} · par {{ v.doneBy?.name }}</span></span></div>
        } @empty { <p class="p-4 text-detail">Aucun</p> }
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
  protected readonly past = computed(() => (this.vaccinations.data() ?? []).filter((v) => v.doneOn).slice(-10).reverse());
  protected readonly soon = computed(() => { const d = new Date(`${this.fmt.today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); });
  protected readonly done = command((api, id: string) => api.post(`/vaccinations/${id}/done`, { date: this.fmt.today() }), { success: () => 'Vaccin noté' });
}
