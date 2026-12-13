import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Incubator } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Icon, PageHeader, Segmented, Sheet, StateView, Stepper } from '../../../shared/ui';

@Component({
  selector: 'gg-incubator-settings',
  imports: [FormsModule, Icon, PageHeader, Segmented, Sheet, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Couveuses" />
    <div class="page">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (i of list; track i.id) {
            <button type="button" class="row" [disabled]="!session.canWrite()" (click)="edit(i)">
              <span class="row-icon"><gg-icon [name]="i.type === 'MANUAL' ? 'hand' : 'bolt'" /></span>
              <span class="row-main"><span class="row-title block">{{ i.name }}</span><span class="row-sub block">{{ i.capacity }} places · {{ i.type === 'MANUAL' ? i.turnsPerDay + ' retournements / jour' : 'automatique' }}{{ i.status !== 'ACTIVE' ? ' · en maintenance' : '' }}</span></span>
            </button>
          } @empty { <p class="p-4 text-detail">Aucune couveuse</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
      @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="edit(null)"><gg-icon name="plus" [size]="20" />Ajouter une couveuse</button> }
    </div>
    <gg-sheet [(open)]="open" [title]="editing()?.name ?? 'Nouvelle couveuse'">
      <input class="field" placeholder="Nom (ex. : Couveuse 3)" [(ngModel)]="name" aria-label="Nom" />
      <div class="mt-3"><gg-segmented [options]="[{ value: 'AUTOMATIC', label: 'Automatique' }, { value: 'MANUAL', label: 'Manuelle' }]" [(value)]="type" label="Type" /></div>
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">Places</span><gg-stepper [(value)]="capacity" [min]="1" [max]="10000" label="Places" /></div>
        @if (type() === 'MANUAL') { <div class="row"><span class="row-main row-title">Retournements par jour</span><gg-stepper [(value)]="turns" [min]="1" [max]="12" label="Retournements par jour" /></div> }
      </div>
      @if (editing(); as e) {
        <button class="btn btn-outline mt-3 w-full" (click)="toggleStatus(e)">{{ e.status === 'ACTIVE' ? 'Mettre en maintenance' : 'Remettre en service' }}</button>
      }
      <button class="btn btn-primary mt-4" [disabled]="!name.trim()" (click)="submit()">Enregistrer</button>
    </gg-sheet>
  `,
})
export class IncubatorSettingsPage {
  protected readonly session = inject(Session);
  protected readonly q = query<Incubator[]>(() => ['incubators'], () => '/incubators');
  protected readonly open = signal(false);
  protected readonly editing = signal<Incubator | null>(null);
  protected readonly type = signal<'AUTOMATIC' | 'MANUAL' | null>('AUTOMATIC');
  protected readonly capacity = signal(56);
  protected readonly turns = signal(3);
  protected name = '';
  private readonly save = command((api, x: { id: string | null; body: object; version?: number }) => (x.id ? api.patch(`/incubators/${x.id}`, x.body, x.version) : api.post('/incubators', x.body)), { success: () => 'Couveuse enregistrée' });
  private readonly status = command((api, x: { id: string; status: string }) => api.post(`/incubators/${x.id}/status`, { status: x.status }), { success: () => 'État modifié' });

  edit(i: Incubator | null) {
    this.editing.set(i);
    this.name = i?.name ?? '';
    this.type.set(i?.type ?? 'AUTOMATIC');
    this.capacity.set(i?.capacity ?? 56);
    this.turns.set(i?.turnsPerDay || 3);
    this.open.set(true);
  }
  submit() {
    const i = this.editing();
    this.save.mutate({ id: i?.id ?? null, body: { name: this.name.trim(), type: this.type(), capacity: this.capacity(), turnsPerDay: this.type() === 'MANUAL' ? this.turns() : 0 }, version: i?.meta.version }, { onSuccess: () => this.open.set(false) });
  }
  toggleStatus(i: Incubator) {
    this.status.mutate({ id: i.id, status: i.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE' }, { onSuccess: () => this.open.set(false) });
  }
}
