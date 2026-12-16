import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Housing, UpdateHousingInput } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Sheet, StateView, Stepper } from '../../../shared/ui';

@Component({
  selector: 'gg-housings',
  imports: [FormsModule, Icon, PageHeader, Sheet, StateView, Stepper, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Bâtiments" />
    <div class="page">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (h of list; track h.id) {
            <div class="row" [class.cursor-pointer]="session.canWrite()" (click)="session.canWrite() && startEdit(h)">
              <span class="row-icon"><gg-icon name="house" /></span>
              <span class="row-main">
                <span class="row-title block">
                  {{ h.name }}
                  @if (h.inMaintenance) {
                    <span class="ml-2 inline-block rounded-full bg-soon/15 px-2 py-0.5 text-[12px] font-medium text-soon">Maintenance</span>
                  }
                </span>
                <span class="row-sub block">{{ 'housing' | label: h.kind }} · {{ h.occupied }} / {{ h.capacity }}</span>
              </span>
              @if (session.canWrite()) { <gg-icon name="chevron" class="text-detail shrink-0" /> }
            </div>
          } @empty { <p class="p-4 text-detail">Aucun bâtiment</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
      @if (session.canWrite()) {
        <button class="btn btn-outline mt-4 w-full" (click)="startAdd()">
          <gg-icon name="plus" [size]="20" />Ajouter un bâtiment
        </button>
      }
      <div class="h-20" aria-hidden="true"></div>
    </div>

    <!-- Sheet ajout / édition -->
    <gg-sheet [(open)]="open" [title]="editing() ? 'Modifier le bâtiment' : 'Nouveau bâtiment'">
      <input class="field" placeholder="Nom" [(ngModel)]="name" aria-label="Nom" maxlength="80" />
      <select class="field mt-3" [(ngModel)]="kindStr" aria-label="Usage">
        @for (k of kinds; track k.value) {
          <option [value]="k.value">{{ k.label }}</option>
        }
      </select>
      <div class="card mt-3 flex items-center justify-between">
        <span>Places</span>
        <gg-stepper [(value)]="capacity" [min]="editing() ? (editing()!.occupied || 1) : 1" [max]="100000" label="Places" />
      </div>

      @if (editing(); as h) {
        <!-- Bouton maintenance -->
        <button class="btn mt-4 w-full" [class]="h.inMaintenance ? 'btn-outline' : 'btn-soft'"
          [disabled]="update.isPending()" (click)="toggleMaintenance(h)">
          {{ h.inMaintenance ? 'Retirer de la maintenance' : 'Mettre en maintenance' }}
        </button>

        <!-- Enregistrer les modifications -->
        <button class="btn btn-primary mt-3 w-full"
          [disabled]="!name.trim() || update.isPending()"
          (click)="submitEdit(h)">
          {{ update.isPending() ? 'Enregistrement\u2026' : 'Enregistrer' }}
        </button>

        <!-- Suppression -->
        @if (h.occupied === 0) {
          @if (confirmingDelete()) {
            <p class="mt-4 text-center text-[14px] text-bad">Supprimer définitivement ce bâtiment ?</p>
            <div class="mt-2 flex gap-2">
              <button class="btn btn-outline flex-1" (click)="confirmingDelete.set(false)">Annuler</button>
              <button class="btn btn-danger flex-1" [disabled]="del.isPending()" (click)="submitDelete(h)">
                {{ del.isPending() ? 'Suppression\u2026' : 'Confirmer' }}
              </button>
            </div>
          } @else {
            <button class="btn btn-danger mt-4 w-full" (click)="confirmingDelete.set(true)">
              Supprimer ce bâtiment
            </button>
          }
        } @else {
          <p class="hint mt-4 text-center">Impossible de supprimer : {{ h.occupied }} animal(aux) présent(s).</p>
        }
      } @else {
        <button class="btn btn-primary mt-4 w-full" [disabled]="!name.trim()" (click)="submit()">Ajouter</button>
      }
    </gg-sheet>
  `,
})
export class HousingsPage {
  protected readonly session = inject(Session);
  protected readonly q = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly open = signal(false);
  protected readonly editing = signal<Housing | null>(null);
  protected readonly confirmingDelete = signal(false);
  protected readonly capacity = signal(50);
  protected name = '';
  protected kindStr = 'BROODER';
  protected readonly kinds = [
    { value: 'BROODER', label: 'Poussinière' },
    { value: 'GROWER', label: 'Croissance' },
    { value: 'BREEDERS', label: 'Reproducteurs' },
    { value: 'ISOLATION', label: 'Isolement' },
  ];

  private readonly save = command(
    (api, body: unknown) => api.post('/housings', body),
    { success: () => 'Bâtiment ajouté' },
  );

  protected readonly update = command(
    (api, { id, ...body }: UpdateHousingInput & { id: string }) => api.patch(`/housings/${id}`, body),
    { success: () => 'Bâtiment mis à jour' },
  );

  protected readonly del = command(
    (api, id: string) => api.delete(`/housings/${id}`),
    { success: () => 'Bâtiment supprimé' },
  );

  startAdd() {
    this.editing.set(null);
    this.name = '';
    this.kindStr = 'BROODER';
    this.capacity.set(50);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  startEdit(h: Housing) {
    this.editing.set(h);
    this.name = h.name;
    this.kindStr = h.kind;
    this.capacity.set(h.capacity);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  submit() {
    this.save.mutate(
      { name: this.name.trim(), kind: this.kindStr, capacity: this.capacity() },
      { onSuccess: () => { this.open.set(false); this.name = ''; } },
    );
  }

  submitEdit(h: Housing) {
    this.update.mutate(
      { id: h.id, name: this.name.trim(), kind: this.kindStr as 'BROODER' | 'GROWER' | 'BREEDERS' | 'ISOLATION', capacity: this.capacity() },
      { onSuccess: () => { this.open.set(false); } },
    );
  }

  toggleMaintenance(h: Housing) {
    this.update.mutate(
      { id: h.id, inMaintenance: !h.inMaintenance },
      { onSuccess: () => { this.open.set(false); } },
    );
  }

  submitDelete(h: Housing) {
    this.del.mutate(
      h.id,
      { onSuccess: () => { this.open.set(false); this.confirmingDelete.set(false); } },
    );
  }
}
