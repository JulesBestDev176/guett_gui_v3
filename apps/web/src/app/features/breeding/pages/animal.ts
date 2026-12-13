import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Animal, Breed } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Chips, PageHeader, Sheet, StateView, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-animal',
  imports: [FormsModule, AuditMeta, Chips, PageHeader, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.tag ?? 'Animal'" />
    <div class="page">
      @if (q.data(); as a) {
        <div class="card">
          <dl class="dl">
            <dt>Sexe</dt><dd>{{ 'sex' | label: a.sex }}</dd>
            <dt>Race</dt><dd>{{ breed(a.breedId) }}</dd>
            <dt>État</dt><dd>{{ 'animal' | label: a.status }}</dd>
            <dt>Origine</dt><dd>{{ 'origin' | label: a.origin }}</dd>
            <dt>Génération</dt><dd>G{{ a.generation }}</dd>
            @if (a.hatchedOn) { <dt>Né le</dt><dd>{{ fmt.day(a.hatchedOn, { relative: false }) }}</dd> }
            @if (a.acquiredOn) { <dt>Arrivé le</dt><dd>{{ fmt.day(a.acquiredOn, { relative: false }) }}</dd> }
            @if (a.supplierName) { <dt>Vendeur</dt><dd>{{ a.supplierName }}</dd> }
          </dl>
          @if (a.probableSires.length) { <p class="hint mt-3">Pères probables : {{ a.probableSires.join(', ') }}</p> }
        </div>
        @if (session.canWrite() && !['DEAD', 'SOLD', 'CULLED'].includes(a.status)) { <button class="btn btn-outline mt-4 w-full" (click)="open.set(true)">Changer l’état</button> }
        <gg-audit-meta [meta]="a.meta" verb="Ajouté" />
      } @else { <gg-state kind="loading" /> }
    </div>
    <gg-sheet [(open)]="open" title="Changer l’état">
      <gg-chips [options]="events" [(value)]="type" label="Nouvel état" />
      <input class="field mt-3" placeholder="Motif (facultatif)" [(ngModel)]="reason" />
      <button class="btn btn-primary mt-4" [disabled]="!type()" (click)="submit()">Enregistrer</button>
    </gg-sheet>
  `,
})
export class AnimalPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<Animal>(() => ['animal', this.id()], () => `/animals/${this.id()}`);
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly open = signal(false);
  protected readonly type = signal<string | null>(null);
  protected reason = '';
  protected readonly events: Option<string>[] = [
    { value: 'ACTIVE_BREEDER', label: 'Reproducteur' }, { value: 'RESTING', label: 'Au repos' }, { value: 'ISOLATED', label: 'Isolé' },
    { value: 'SOLD', label: 'Vendu' }, { value: 'CULLED', label: 'Réformé' }, { value: 'DEATH', label: 'Mort' },
  ];
  private readonly save = command((api, body: unknown) => api.post(`/animals/${this.id()}/events`, body), { success: () => 'État mis à jour' });
  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
  submit() {
    this.save.mutate({ type: this.type(), date: this.fmt.today(), reason: this.reason.trim() || undefined }, { onSuccess: () => this.open.set(false) });
  }
}
