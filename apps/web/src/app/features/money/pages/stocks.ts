import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { StockItem } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-stocks',
  imports: [FormsModule, RouterLink, Icon, PageHeader, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Stocks" />
    <div class="page">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) { <gg-state title="Aucun article suivi" message="Ajoutez l’aliment, les vaccins et les médicaments à suivre." icon="box" /> }
      @else {
        <div class="card-flush">
          @for (s of q.data(); track s.id) {
            <a [routerLink]="['/stocks', s.id]" class="row">
              <span class="row-icon"><gg-icon name="box" [badge]="s.low ? 'warn' : null" /></span>
              <span class="row-main"><span class="row-title block">{{ s.name }}</span><span class="row-sub block" [class.!text-soon]="s.low">{{ s.daysLeft !== null ? 'environ ' + s.daysLeft + ' jours' : 'consommation inconnue' }}{{ s.low ? ' · stock bas' : '' }}</span></span>
              <b class="tnum">{{ s.quantity }} <span class="font-normal text-text">{{ 'unit' | label: s.unit }}</span></b>
            </a>
          }
        </div>
      }
      @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="adding.set(true)"><gg-icon name="plus" [size]="20" />Suivre un article</button> }
    </div>
    <gg-sheet [(open)]="adding" title="Nouvel article">
      <input class="field" placeholder="Nom (ex. : Aliment ponte)" [(ngModel)]="name" aria-label="Nom" />
      <div class="mt-3 grid grid-cols-2 gap-3">
        <select class="field" [(ngModel)]="kind" aria-label="Type">@for (k of kinds; track k) { <option [value]="k">{{ 'stockKind' | label: k }}</option> }</select>
        <select class="field" [(ngModel)]="unit" aria-label="Unité">@for (u of units; track u) { <option [value]="u">{{ 'unit' | label: u }}</option> }</select>
      </div>
      <label class="label mt-3" for="th">Prévenir sous</label>
      <input id="th" class="field" inputmode="numeric" [(ngModel)]="threshold" />
      <button class="btn btn-primary mt-4" [disabled]="!name.trim()" (click)="create()">Ajouter</button>
    </gg-sheet>
  `,
})
export class StocksPage {
  protected readonly session = inject(Session);
  protected readonly q = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  protected readonly adding = signal(false);
  protected name = '';
  protected kind = 'FEED';
  protected unit = 'BAG';
  protected threshold = '2';
  protected readonly kinds = ['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER'];
  protected readonly units = ['BAG', 'KG', 'G', 'L', 'ML', 'UNIT', 'DOSE'];
  private readonly save = command((api, body: unknown) => api.post('/stock-items', body), { success: () => 'Article ajouté' });
  create() {
    this.save.mutate({ name: this.name.trim(), kind: this.kind, unit: this.unit, threshold: Math.max(0, Math.round(+this.threshold || 0)) }, { onSuccess: () => { this.adding.set(false); this.name = ''; } });
  }
}
