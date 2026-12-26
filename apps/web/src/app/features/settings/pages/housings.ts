import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { Housing, UpdateHousingInput } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Chips, Icon, PageHeader, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-housings',
  imports: [Chips, Icon, LabelPipe, PageHeader, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Bâtiments" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (h of list; track h.id) {
            <button type="button" class="row" [disabled]="!session.canWrite()" (click)="startEdit(h)">
              <span class="tile"><gg-icon name="house" [size]="21" /></span>
              <span class="row-main">
                <span class="row-title block">{{ h.name }}</span>
                <span class="row-sub block tnum">{{ 'housing' | label: h.kind }}, {{ h.occupied }} sur {{ h.capacity }}</span>
                <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-tile-2" aria-hidden="true"><span class="block h-full rounded-full bg-brand" [style.width.%]="h.capacity ? (h.occupied / h.capacity) * 100 : 0"></span></span>
              </span>
              @if (h.inMaintenance) { <span class="badge badge-warn">Maintenance</span> }
              @if (session.canWrite()) { <gg-icon name="chevron" [size]="18" color="var(--color-dash)" /> }
            </button>
          } @empty { <p class="p-4 text-detail">Aucun bâtiment</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="startAdd()">Ajouter un bâtiment</button></div> }

    <gg-sheet [(open)]="open" [title]="editing()?.name ?? 'Nouveau bâtiment'">
      <gg-text-field label="Nom" icon="house" [(value)]="name" [maxlength]="80" />
      <h3 class="label mt-4">Pour quoi</h3>
      <gg-chips [options]="kinds" [value]="kind()" (valueChange)="kind.set($event ?? 'BROODER')" label="Usage" />
      <div class="card-flush mt-4"><div class="row"><span class="row-main row-title">Places</span><gg-stepper [(value)]="capacity" [min]="editing()?.occupied || 1" [max]="100000" label="Places" /></div></div>
      @if (editing(); as h) {
        <button class="btn btn-outline mt-3 w-full" [disabled]="update.isPending()" (click)="toggleMaintenance(h)">{{ h.inMaintenance ? 'Remettre en service' : 'Mettre en maintenance' }}</button>
        <button class="btn btn-primary mt-3 w-full" [disabled]="!name().trim() || update.isPending()" (click)="submitEdit(h)">{{ update.isPending() ? 'Enregistrement…' : 'Enregistrer' }}</button>
        @if (h.occupied === 0) {
          @if (confirmingDelete()) {
            <p class="error-text mt-4 text-center">Supprimer définitivement ce bâtiment ?</p>
            <div class="mt-2 flex gap-2">
              <button class="btn btn-outline flex-1" (click)="confirmingDelete.set(false)">Annuler</button>
              <button class="btn btn-danger flex-1" [disabled]="del.isPending()" (click)="submitDelete(h)">{{ del.isPending() ? 'Suppression…' : 'Confirmer' }}</button>
            </div>
          } @else { <button class="btn btn-danger mt-3 w-full" (click)="confirmingDelete.set(true)">Supprimer ce bâtiment</button> }
        } @else { <p class="hint mt-3 text-center">Il y a {{ h.occupied }} {{ h.occupied > 1 ? 'sujets' : 'sujet' }} dedans : on ne peut pas le supprimer.</p> }
      } @else {
        <button class="btn btn-primary mt-4 w-full" [disabled]="!name().trim() || save.isPending()" (click)="submit()">Ajouter</button>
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
  protected readonly name = signal('');
  protected readonly kind = signal<Housing['kind']>('BROODER');
  protected readonly kinds: Option<Housing['kind']>[] = [
    { value: 'BROODER', label: 'Poussinière' },
    { value: 'GROWER', label: 'Croissance' },
    { value: 'BREEDERS', label: 'Reproducteurs' },
    { value: 'ISOLATION', label: 'Isolement' },
  ];

  protected readonly save = command(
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
    this.name.set('');
    this.kind.set('BROODER');
    this.capacity.set(50);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  startEdit(h: Housing) {
    this.editing.set(h);
    this.name.set(h.name);
    this.kind.set(h.kind);
    this.capacity.set(h.capacity);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  submit() {
    this.save.mutate(
      { name: this.name().trim(), kind: this.kind(), capacity: this.capacity() },
      { onSuccess: () => { this.open.set(false); this.name.set(''); } },
    );
  }

  submitEdit(h: Housing) {
    this.update.mutate(
      { id: h.id, name: this.name().trim(), kind: this.kind(), capacity: this.capacity() },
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
