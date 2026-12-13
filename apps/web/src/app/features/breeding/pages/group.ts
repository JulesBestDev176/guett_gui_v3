import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Animal, BreedingGroup } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { Api } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Toasts } from '../../../core/ui/toast';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { AuditMeta, Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-group',
  imports: [RouterLink, AuditMeta, Icon, PageHeader, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Groupe'" />
    <div class="page">
      @if (q.data(); as g) {
        <div class="card">
          <p class="text-[17px]"><b>{{ g.males }}</b> coq{{ g.males > 1 ? 's' : '' }} · <b>{{ g.females }}</b> poule{{ g.females > 1 ? 's' : '' }}</p>
          @if (g.noMale) { <p class="alert alert-soon mt-3">Pas de coq : les œufs de ce groupe ne sont pas fécondés.</p> }
          @else if (g.femalesPerMale && g.femalesPerMale > target()) { <p class="alert alert-soon mt-3">{{ g.femalesPerMale }} poules par coq, la cible est {{ target() }}.</p> }
        </div>
        <h2 class="section-title">Membres</h2>
        <div class="card-flush">
          @for (m of g.members; track m.animalId) {
            <div class="row">
              <a [routerLink]="['/animaux', m.animalId]" class="row-main"><span class="row-title block">{{ m.tag }}</span><span class="row-sub block">{{ m.sex === 'MALE' ? 'Coq' : 'Poule' }} · depuis {{ fmt.day(m.since, { relative: false }) }}</span></a>
              @if (session.canWrite()) { <button class="btn btn-ghost" (click)="remove(m.animalId)">Retirer</button> }
            </div>
          }
        </div>
        @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="adding.set(true)"><gg-icon name="plus" [size]="20" />Ajouter un animal</button> }
        <gg-audit-meta [meta]="g.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>
    <gg-sheet [(open)]="adding" title="Ajouter au groupe">
      <div class="card-flush">
        @for (a of candidates(); track a.id) {
          <button type="button" class="row" (click)="assign(a)"><span class="row-main"><span class="row-title block">{{ a.tag }} · {{ a.sex === 'MALE' ? 'Coq' : 'Poule' }}</span><span class="row-sub block">{{ a.groupId ? 'dans un autre groupe' : 'sans groupe' }}</span></span><gg-icon name="plus" /></button>
        } @empty { <p class="p-4 text-detail">Aucun animal disponible de cette race.</p> }
      </div>
    </gg-sheet>
  `,
})
export class GroupPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  readonly id = input.required<string>();
  protected readonly q = query<BreedingGroup>(() => ['group', this.id()], () => `/groups/${this.id()}`);
  private readonly animals = query<Animal[]>(() => ['animals'], () => '/animals');
  protected readonly adding = signal(false);
  protected readonly target = computed(() => this.session.farm()?.settings.femalesPerMaleTarget ?? 4);
  protected readonly candidates = computed(() => (this.animals.data() ?? []).filter((a) => a.breedId === this.q.data()?.breedId && a.groupId !== this.id()));

  async assign(a: Animal, confirmInbreeding = false): Promise<void> {
    try {
      await this.api.post(`/groups/${this.id()}/assign`, { animalId: a.id, from: this.fmt.today(), confirmInbreeding });
      this.toasts.show(`${a.tag} ajouté`);
      this.adding.set(false);
      void this.qc.invalidateQueries();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'INBREEDING_RISK') {
        if (confirm(`${a.tag} est peut-être le père d’une poule du groupe. L’ajouter quand même ?`)) return this.assign(a, true);
        return;
      }
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    }
  }

  async remove(animalId: string) {
    await this.api.post(`/groups/${this.id()}/remove/${animalId}`).catch((e) => this.toasts.error(e.message));
    void this.qc.invalidateQueries();
  }
}
