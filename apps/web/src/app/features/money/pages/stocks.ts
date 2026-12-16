import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { StockItem } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Sheet, StateView } from '../../../shared/ui';

const PAGE = 10;

@Component({
  selector: 'gg-stocks',
  imports: [FormsModule, RouterLink, Icon, PageHeader, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Stocks" />
    <div class="page">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) { <gg-state title="Aucun article suivi" message="Ajoutez l'aliment, les vaccins et les produits a suivre." icon="box" /> }
      @else {
        <div class="card-flush">
          @for (s of visible(); track s.id) {
            <a [routerLink]="['/stocks', s.id]" class="row !min-h-16">
              <span class="row-icon">
                <gg-icon name="box" [badge]="(s.openQty ?? s.openCount) > 0 ? 'warn' : null" />
              </span>
              <span class="row-main">
                <span class="row-title block">{{ s.name }}</span>
                @if (s.openQty !== null) {
                  @if (s.openQty > 0) { <span class="row-sub block text-soon">{{ s.openQty }} {{ 'unit' | label: s.unit }} en cours</span> }
                  @else { <span class="row-sub block">Aucune quantite en cours</span> }
                } @else {
                  @if (s.openCount > 0) { <span class="row-sub block text-soon">{{ s.openCount }} {{ 'unit' | label: s.unit }} en cours</span> }
                  @else { <span class="row-sub block">Aucune unite en cours</span> }
                }
              </span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
        @if ((q.data()?.length ?? 0) > ps) {
          <button class="btn btn-outline mt-3 w-full" (click)="showAll.set(!showAll())">
            @if (showAll()) { Voir moins } @else { Voir les {{ (q.data()?.length ?? 0) - ps }} autres }
          </button>
        }
      }
      @if (session.canWrite()) {
        <button class="btn btn-outline mt-4 w-full" (click)="adding.set(true)"><gg-icon name="plus" [size]="20" />Suivre un article</button>
      }
    </div>
    <gg-sheet [(open)]="adding" title="Nouvel article">
      <input class="field" placeholder="Nom (ex. : Aliment ponte)" [(ngModel)]="name" aria-label="Nom" />
      <div class="mt-3 grid grid-cols-2 gap-3">
        <select class="field" [(ngModel)]="kind" aria-label="Type">
          @for (k of kinds; track k) { <option [value]="k">{{ 'stockKind' | label: k }}</option> }
        </select>
        <select class="field" [(ngModel)]="unit" aria-label="Unite">
          @for (u of units; track u) { <option [value]="u">{{ 'unit' | label: u }}</option> }
        </select>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!name.trim() || save.isPending()" (click)="create()">
        {{ save.isPending() ? 'Ajout...' : 'Ajouter' }}
      </button>
    </gg-sheet>
  `,
})
export class StocksPage {
  protected readonly session = inject(Session);
  protected readonly q = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  protected readonly ps = PAGE;
  protected readonly showAll = signal(false);
  protected readonly visible = computed(() => {
    const all = this.q.data() ?? [];
    return this.showAll() ? all : all.slice(0, PAGE);
  });
  protected readonly adding = signal(false);
  protected name = '';
  protected kind = 'FEED';
  protected unit = 'BAG';
  protected readonly kinds = ['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER'];
  protected readonly units = ['BAG', 'KG', 'G', 'L', 'ML', 'UNIT', 'DOSE'];
  private readonly save = command((api, body: unknown) => api.post('/stock-items', body), { success: () => 'Article ajoute' });

  create() {
    this.save.mutate({ name: this.name.trim(), kind: this.kind, unit: this.unit }, { onSuccess: () => { this.adding.set(false); this.name = ''; } });
  }
}
