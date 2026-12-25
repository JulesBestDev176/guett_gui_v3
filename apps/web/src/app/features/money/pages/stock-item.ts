import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { StockItem } from '@guettgui/contracts';
import { CONTINUOUS_UNITS } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, PageHeader, Sheet, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-stock-item',
  imports: [FormsModule, AuditMeta, PageHeader, Sheet, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Article'" />
    <div class="page">
      @if (q.data(); as s) {

        <!-- Carte resume -->
        <div class="card">
          @if (isContinuous(s)) {
            @if (s.openQty) {
              <p><span class="tnum text-[32px] font-semibold">{{ s.openQty }}</span> <span class="text-text">{{ 'unit' | label: s.unit }} en cours</span></p>
            } @else {
              <p class="text-text">Aucune quantité en cours</p>
            }
          } @else {
            @if (s.openCount) {
              <p><span class="tnum text-[32px] font-semibold">1</span> <span class="text-text">{{ 'unit' | label: s.unit }} en cours</span></p>
            } @else {
              <p class="text-text">Aucune unité en cours</p>
            }
            @if (s.pendingCount) {
              <p class="hint mt-1">{{ s.pendingCount }} {{ 'unit' | label: s.unit }} en reserve</p>
            }
          }

          @if (session.canWrite()) {
            <div class="mt-4 flex flex-col gap-2">
              <button class="btn btn-outline w-full" (click)="sheetAdd.set(true)">+ Ajouter en stock</button>
              @if (!isContinuous(s) && s.pendingCount > 0 && s.openCount === 0) {
                <button class="btn btn-outline w-full" (click)="sheetStart.set(true)">Ouvrir le suivant</button>
              }
              @if (s.openCount > 0 || (isContinuous(s) && s.openQty)) {
                <button class="btn btn-primary w-full" (click)="sheetClose.set(true)">Terminer</button>
              }
            </div>
          }
        </div>

        <!-- Historique -->
        @if (s.units.length) {
          <h2 class="section-title">Historique</h2>
          <div class="card-flush">
            @for (u of visibleUnits(); track u.id) {
              <div class="row !min-h-14 text-[15px]">
                <span class="row-main">
                  <span class="block font-medium">
                    @if (u.qty !== null) { {{ u.qty }} {{ 'unit' | label: s.unit }} · }
                    @if (u.startedOn) { Ouvert le {{ fmt.day(u.startedOn) }} }
                    @else { Ajoute le {{ fmt.day(u.addedOn) }} }
                  </span>
                  <span class="row-sub block">
                    @if (u.status === 'CLOSED') {
                      Terminé le {{ fmt.day(u.closedOn!) }} · {{ u.durationDays }} j
                      @if (u.consumed !== null) { · consomme {{ u.consumed }} {{ 'unit' | label: s.unit }} }
                    } @else if (u.status === 'OPEN') {
                      En cours depuis {{ daysSince(u.startedOn!) }} j
                    } @else {
                      En reserve
                    }
                  </span>
                </span>
                @if (u.status === 'OPEN') { <span class="badge badge-warn text-xs">En cours</span> }
                @else if (u.status === 'PENDING') { <span class="badge text-xs">Reserve</span> }
              </div>
            }
          </div>
          @if (s.units.length > histPage) {
            <button class="btn btn-outline mt-3 w-full" (click)="showAllHist.set(!showAllHist())">
              @if (showAllHist()) { Voir moins } @else { Voir les {{ s.units.length - histPage }} autres }
            </button>
          }
        }
        <gg-audit-meta [meta]="s.meta" verb="Ajoute" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <!-- Sheet : Ajouter en stock -->
    <gg-sheet [(open)]="sheetAdd" title="Ajouter en stock">
      @if (q.data(); as s) {
        @if (isContinuous(s)) {
          <label class="hint mb-1 block" for="add-qty">Quantité ({{ 'unit' | label: s.unit }})</label>
          <input id="add-qty" class="field" type="number" min="0.1" step="0.5" [(ngModel)]="addQty" placeholder="ex. 25" aria-label="Quantité" />
        } @else {
          <label class="hint mb-1 block" for="add-count">Nombre de {{ 'unit' | label: s.unit }}</label>
          <input id="add-count" class="field" type="number" min="1" step="1" [(ngModel)]="addCount" placeholder="ex. 5" aria-label="Quantité" />
        }
        <label class="hint mb-1 mt-3 block" for="add-date">Date</label>
        <input id="add-date" class="field" type="date" [(ngModel)]="addDate" [max]="fmt.today()" aria-label="Date" />
        <button class="btn btn-primary mt-4" [disabled]="!addDate || addInvalid(s) || cmdAdd.isPending()" (click)="doAdd(s)">
          {{ cmdAdd.isPending() ? 'Enregistrement...' : 'Ajouter' }}
        </button>
      }
    </gg-sheet>

    <!-- Sheet : Ouvrir le suivant (discret) -->
    <gg-sheet [(open)]="sheetStart" title="Ouvrir le suivant">
      @if (q.data(); as s) {
        <p class="hint mb-3">{{ s.pendingCount }} {{ 'unit' | label: s.unit }} en reserve · ouverture du plus ancien en premier.</p>
        <label class="hint mb-1 block" for="start-date">Date d'ouverture</label>
        <input id="start-date" class="field" type="date" [(ngModel)]="startDate" [max]="fmt.today()" aria-label="Date" />
        <button class="btn btn-primary mt-4" [disabled]="!startDate || cmdStart.isPending()" (click)="doStart()">
          {{ cmdStart.isPending() ? 'Enregistrement...' : 'Ouvrir' }}
        </button>
      }
    </gg-sheet>

    <!-- Sheet : Terminer -->
    <gg-sheet [(open)]="sheetClose" [title]="closeTitle()">
      @if (q.data(); as s) {
        @if (isContinuous(s)) {
          <label class="hint mb-1 block" for="close-qty">Quantité restante ({{ 'unit' | label: s.unit }})</label>
          <input id="close-qty" class="field" type="number" min="0" [max]="openQtyStr(s)" step="0.5" [(ngModel)]="closeRemainingQty" placeholder="ex. 2.5" aria-label="Quantité restante" />
          @if (closeRemainingQty !== null && s.openQty !== null && closeRemainingQty > s.openQty) {
            <p class="hint text-warn mt-1">Ne peut pas depasser {{ s.openQty }} {{ 'unit' | label: s.unit }}</p>
          }
        }
        <label class="hint mb-1 mt-3 block" for="close-date">Date de fermeture</label>
        <input id="close-date" class="field" type="date" [(ngModel)]="closeDate" [min]="startedOnStr(s)" [max]="fmt.today()" aria-label="Date" />
        @if (closeDateError(s)) { <p class="hint text-warn mt-1">{{ closeDateError(s) }}</p> }
        <button class="btn btn-primary mt-4" [disabled]="!closeDate || !!closeDateError(s) || closeInvalid(s) || cmdClose.isPending()" (click)="doClose(s)">
          {{ cmdClose.isPending() ? 'Enregistrement...' : 'Terminer' }}
        </button>
      }
    </gg-sheet>
  `,
})
export class StockItemPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<StockItem>(() => ['stock-item', this.id()], () => `/stock-items/${this.id()}`);

  protected readonly histPage = 8;
  protected readonly showAllHist = signal(false);
  protected readonly visibleUnits = computed(() => {
    const all = this.q.data()?.units ?? [];
    return this.showAllHist() ? all : all.slice(0, this.histPage);
  });

  protected readonly sheetAdd = signal(false);
  protected addCount = 1;
  protected addQty: number | null = null;
  protected addDate = '';

  protected readonly sheetStart = signal(false);
  protected startDate = '';

  protected readonly sheetClose = signal(false);
  protected closeDate = '';
  protected closeRemainingQty: number | null = null;

  protected readonly cmdAdd = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/add`, body), { success: () => 'Ajouté' });
  protected readonly cmdStart = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/start`, body), { success: () => 'Ouvert' });
  protected readonly cmdClose = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/close`, body), { success: () => 'Terminé' });

  isContinuous(s: StockItem): boolean {
    return (CONTINUOUS_UNITS as readonly string[]).includes(s.unit);
  }

  addInvalid(s: StockItem): boolean {
    return this.isContinuous(s) ? !this.addQty || this.addQty <= 0 : this.addCount < 1;
  }

  startedOnStr(s: StockItem): string {
    return s.units.find((u) => u.status === 'OPEN')?.startedOn ?? '';
  }

  openQtyStr(s: StockItem): string {
    return s.openQty !== null ? String(s.openQty) : '';
  }

  closeTitle(): string {
    const s = this.q.data();
    if (!s) return 'Terminer';
    const startedOn = this.startedOnStr(s);
    return startedOn ? `Terminer (ouvert le ${this.fmt.day(startedOn)})` : 'Terminer';
  }

  closeDateError(s: StockItem): string {
    const min = this.startedOnStr(s);
    if (this.closeDate && min && this.closeDate < min) {
      return `La date ne peut pas etre avant le ${this.fmt.day(min)}`;
    }
    return '';
  }

  closeInvalid(s: StockItem): boolean {
    if (!this.isContinuous(s)) return false;
    return this.closeRemainingQty === null || (s.openQty !== null && this.closeRemainingQty > s.openQty);
  }

  daysSince(date: string): number {
    return Math.round((Date.now() - new Date(date).getTime()) / 86400000);
  }

  doAdd(s: StockItem) {
    const body = this.isContinuous(s) ? { date: this.addDate, qty: this.addQty } : { date: this.addDate, count: this.addCount };
    this.cmdAdd.mutate(body, { onSuccess: () => { this.sheetAdd.set(false); this.addCount = 1; this.addQty = null; this.addDate = ''; } });
  }

  doStart() {
    this.cmdStart.mutate({ date: this.startDate }, { onSuccess: () => { this.sheetStart.set(false); this.startDate = ''; } });
  }

  doClose(s: StockItem) {
    const body = this.isContinuous(s) ? { date: this.closeDate, remainingQty: this.closeRemainingQty } : { date: this.closeDate };
    this.cmdClose.mutate(body, { onSuccess: () => { this.sheetClose.set(false); this.closeDate = ''; this.closeRemainingQty = null; } });
  }
}
