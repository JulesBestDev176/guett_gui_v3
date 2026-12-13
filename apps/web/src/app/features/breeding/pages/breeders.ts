import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { Animal, Breed, BreedingGroup } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Segmented, Sheet, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-breeders',
  imports: [FormsModule, RouterLink, Icon, PageHeader, Segmented, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Reproducteurs" />
    <div class="page">
      <gg-segmented [options]="[{ value: 'groups', label: 'Groupes' }, { value: 'animals', label: 'Animaux' }]" [(value)]="tab" label="Vue" />
      @if (tab() === 'groups') {
        @if (groups.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
        @else {
          <div class="mt-3 flex flex-col gap-3">
            @for (g of groups.data(); track g.id) {
              <a [routerLink]="['/groupes', g.id]" class="card flex items-center gap-3">
                <span class="row-icon text-[20px] font-semibold">{{ g.code }}</span>
                <span class="flex-1"><b class="block">{{ g.name }} · {{ breed(g.breedId) }}</b>
                  <span class="text-[14px]" [class.text-soon]="g.noMale" [class.text-text]="!g.noMale">{{ g.males }} coq{{ g.males > 1 ? 's' : '' }} · {{ g.females }} poule{{ g.females > 1 ? 's' : '' }}{{ g.noMale ? ' · sans coq' : g.femalesPerMale ? ' · ' + g.femalesPerMale + ' poules par coq' : '' }}</span></span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
          @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="openNew()"><gg-icon name="plus" [size]="20" />Nouveau groupe</button> }
        }
      } @else {
        @if (session.canWrite()) { <a routerLink="/animaux/nouveau" class="btn btn-outline mt-3 w-full"><gg-icon name="plus" [size]="20" />Ajouter un animal</a> }
        <div class="card-flush mt-3">
          @for (a of animals.data(); track a.id) {
            <a [routerLink]="['/animaux', a.id]" class="row">
              <span class="row-icon"><gg-icon name="hen" /></span>
              <span class="row-main"><span class="row-title block">{{ a.tag }} · {{ 'sex' | label: a.sex }}</span><span class="row-sub block">{{ breed(a.breedId) }} · {{ 'animal' | label: a.status }} · G{{ a.generation }}{{ a.groupId ? ' · groupe ' + groupCode(a.groupId) : '' }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          } @empty { <p class="p-4 text-detail">Aucun animal</p> }
        </div>
      }
    </div>
    <gg-sheet [(open)]="adding" title="Nouveau groupe">
      <div class="grid grid-cols-3 gap-3">
        <input class="field" placeholder="Code" [(ngModel)]="code" aria-label="Code" maxlength="10" />
        <input class="field col-span-2" placeholder="Nom" [(ngModel)]="name" aria-label="Nom" />
      </div>
      <select class="field mt-3" [(ngModel)]="breedId" aria-label="Race">@for (b of breeds.data(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }</select>
      <button class="btn btn-primary mt-4" [disabled]="!code.trim() || !name.trim() || !breedId" (click)="create()">Créer</button>
    </gg-sheet>
  `,
})
export class BreedersPage {
  protected readonly session = inject(Session);
  protected readonly tab = signal<'groups' | 'animals' | null>('groups');
  protected readonly groups = query<BreedingGroup[]>(() => ['groups'], () => '/groups');
  protected readonly animals = query<Animal[]>(() => ['animals'], () => '/animals');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly adding = signal(false);
  protected code = '';
  protected name = '';
  protected breedId = '';
  private readonly save = command((api, body: unknown) => api.post('/groups', body), { success: () => 'Groupe créé' });
  private readonly groupById = computed(() => new Map((this.groups.data() ?? []).map((g) => [g.id, g.code])));

  /** Ouvre le formulaire avec la première race déjà choisie (la liste ne montre jamais un choix vide). */
  openNew() {
    if (!this.breedId) this.breedId = this.breeds.data()?.[0]?.id ?? '';
    this.adding.set(true);
  }

  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
  groupCode(id: string) {
    return this.groupById().get(id) ?? '';
  }
  create() {
    this.save.mutate({ code: this.code.trim(), name: this.name.trim(), breedId: this.breedId }, { onSuccess: () => { this.adding.set(false); this.code = ''; this.name = ''; } });
  }
}
