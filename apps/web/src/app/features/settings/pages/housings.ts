import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Housing } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Chips, Icon, PageHeader, Sheet, StateView, Stepper, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-housings',
  imports: [FormsModule, Chips, Icon, PageHeader, Sheet, StateView, Stepper, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Bâtiments" />
    <div class="page">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (h of list; track h.id) {
            <div class="row"><span class="row-icon"><gg-icon name="house" /></span><span class="row-main"><span class="row-title block">{{ h.name }}</span><span class="row-sub block">{{ 'housing' | label: h.kind }} · {{ h.occupied }} / {{ h.capacity }}</span></span></div>
          } @empty { <p class="p-4 text-detail">Aucun bâtiment</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
      @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="open.set(true)"><gg-icon name="plus" [size]="20" />Ajouter un bâtiment</button> }
    </div>
    <gg-sheet [(open)]="open" title="Nouveau bâtiment">
      <input class="field" placeholder="Nom" [(ngModel)]="name" aria-label="Nom" />
      <div class="mt-3"><gg-chips [options]="kinds" [(value)]="kind" label="Usage" /></div>
      <div class="card mt-3 flex items-center justify-between"><span>Places</span><gg-stepper [(value)]="capacity" [min]="1" [max]="100000" label="Places" /></div>
      <button class="btn btn-primary mt-4" [disabled]="!name.trim()" (click)="submit()">Ajouter</button>
    </gg-sheet>
  `,
})
export class HousingsPage {
  protected readonly session = inject(Session);
  protected readonly q = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly open = signal(false);
  protected readonly kind = signal<string | null>('BROODER');
  protected readonly capacity = signal(50);
  protected name = '';
  protected readonly kinds: Option<string>[] = [{ value: 'BROODER', label: 'Poussinière' }, { value: 'GROWER', label: 'Croissance' }, { value: 'BREEDERS', label: 'Reproducteurs' }, { value: 'ISOLATION', label: 'Isolement' }];
  private readonly save = command((api, body: unknown) => api.post('/housings', body), { success: () => 'Bâtiment ajouté' });
  submit() {
    this.save.mutate({ name: this.name.trim(), kind: this.kind(), capacity: this.capacity() }, { onSuccess: () => { this.open.set(false); this.name = ''; } });
  }
}
