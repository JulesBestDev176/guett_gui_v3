import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Icon, PageHeader, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-sync-page',
  imports: [Icon, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Envoi des saisies" />
    <div class="page">
      <div class="card flex items-center gap-3">
        <gg-icon [name]="outbox.online() ? 'cloudOk' : 'cloudOff'" [size]="28" [color]="outbox.online() ? 'var(--color-good)' : 'var(--color-soon)'" />
        <div class="flex-1">
          <p class="font-medium">{{ outbox.online() ? 'Connecté' : 'Hors ligne' }}</p>
          <p class="hint">{{ outbox.pending().length ? outbox.pending().length + ' saisie(s) en attente' : 'Tout est envoyé' }}</p>
        </div>
        @if (outbox.pending().length && outbox.online()) { <button class="btn btn-outline" [disabled]="outbox.syncing()" (click)="outbox.flush()">Envoyer</button> }
      </div>
      @if (outbox.pending().length) {
        <h2 class="section-title">En attente</h2>
        <div class="card-flush">
          @for (w of outbox.pending(); track w.key) {
            <div class="row">
              <span class="row-icon"><gg-icon [name]="w.error ? 'warning' : 'clock'" [color]="w.error ? 'var(--color-bad)' : 'currentColor'" /></span>
              <span class="row-main"><span class="row-title block">{{ w.label }}</span><span class="row-sub block" [class.!text-bad]="!!w.error">{{ w.error ?? 'Saisi ' + fmt.when(w.createdAt) }}</span></span>
              @if (w.error) { <button class="btn btn-ghost" (click)="outbox.discard(w.key)">Retirer</button> }
            </div>
          }
        </div>
      } @else {
        <div class="mt-4"><gg-state title="Rien en attente" message="Sans réseau, vos saisies restent sur le téléphone et partent toutes seules au retour de la connexion." icon="cloudOk" /></div>
      }
    </div>
  `,
})
export class SyncPage {
  protected readonly outbox = inject(Outbox);
  protected readonly fmt = inject(Format);
}
