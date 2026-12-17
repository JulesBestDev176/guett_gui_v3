import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { EggCollection } from '@guettgui/contracts';
import { Outbox } from '../../../core/offline/outbox';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';

type ExitType = 'HOUSEHOLD' | 'LOSS' | 'EXPIRED' | 'SOFT_SHELL' | 'CRACKED' | 'SMALL' | 'DIRTY' | 'DEFORMED' | 'GIFT' | 'OTHER';

/** Sortie d'œufs : l'utilisateur choisit la collecte et la quantité. */
@Component({
  selector: 'gg-egg-exit',
  imports: [FormsModule, PageHeader, StateView, Stepper, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Sortir des œufs" />
    <div class="page !pb-40">
      <label class="label" for="egg-exit-reason">Motif de sortie</label>
      <select id="egg-exit-reason" class="field" [(ngModel)]="type" required>
        <option [ngValue]="null" disabled>Choisir un motif</option>
        @for (option of types; track option.value) {
          <option [ngValue]="option.value">{{ option.label }}</option>
        }
      </select>

      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (inStock().length) {
        <h2 class="section-title">Collectes en stock <small>Toucher pour sélectionner</small></h2>
        <div class="card-flush">
          @for (c of inStock(); track c.id) {
            <div class="row cursor-pointer" [class.!bg-brand-tint]="isSelected(c.id)" [class.!border-l-3]="isSelected(c.id)" [class.!border-l-brand]="isSelected(c.id)" (click)="toggle(c)">
              @if (isSelected(c.id)) {
                <span class="flex size-8 items-center justify-center rounded-full bg-brand-tint-2 text-brand-text"><gg-icon name="check" [size]="16" [stroke]="2.5" /></span>
              }
              <span class="row-main">
                <span class="row-title block">{{ fmt.day(c.date, { relative: false }) }} · {{ c.poolCode }}</span>
                <span class="row-sub block tnum">{{ c.lotCode }} · J{{ c.ageDays }} · {{ c.available }} dispo</span>
              </span>
              @if (isSelected(c.id)) {
                <gg-stepper [value]="selections()[c.id]!" [max]="c.available" label="Quantité" (click)="$event.stopPropagation()" (valueChange)="onQtyChange(c.id, $event)" />
              } @else {
                <span class="tnum text-[15px] font-semibold">{{ c.available }}</span>
              }
            </div>
          }
        </div>
        @if (total() > 0) {
          <p class="hint mt-2 text-center tnum">{{ selectedCount() }} collecte{{ selectedCount() > 1 ? 's' : '' }} · {{ total() }} œuf{{ total() > 1 ? 's' : '' }}</p>
        }
      } @else {
        <gg-state title="Aucun œuf en stock" icon="egg" message="Les collectes disponibles apparaîtront ici." />
      }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!canSubmit()" (click)="submit()">Sortir {{ total() }} œufs</button></div>
  `,
})
export class EggExitPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  protected readonly types: Option<ExitType>[] = [
    { value: 'HOUSEHOLD', label: 'Mangés à la maison' },
    { value: 'LOSS', label: 'Cassés / perdus' },
    { value: 'EXPIRED', label: 'Trop vieux' },
    { value: 'SOFT_SHELL', label: 'Coquille molle' },
    { value: 'CRACKED', label: 'Fêlés' },
    { value: 'SMALL', label: 'Trop petits (non matures)' },
    { value: 'DIRTY', label: 'Sales / souillés' },
    { value: 'DEFORMED', label: 'Difformes' },
    { value: 'GIFT', label: 'Donnés' },
    { value: 'OTHER', label: 'Autre' },
  ];
  protected readonly type = signal<ExitType | null>(null);
  protected readonly stock = query<EggCollection[]>(() => ['egg-collections', 'stock'], () => '/egg-collections', () => ({ inStock: true }));
  protected readonly inStock = computed(() => [...(this.stock.data() ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1)));

  /** Map collectionId → quantity selected */
  protected readonly selections = signal<Record<string, number>>({});

  protected readonly total = computed(() => Object.values(this.selections()).reduce((a, q) => a + q, 0));
  protected readonly selectedCount = computed(() => Object.keys(this.selections()).length);
  protected readonly canSubmit = computed(() => !!this.type() && this.total() > 0 && !this.save.isPending() && !this.save.isSuccess());
  protected readonly save = command((_api, body: unknown) => this.outbox.send('/egg-exits', body, `Sortie d'œufs`), { success: (result) => result.queued ? `Sortie gardée en attente d'envoi` : `${this.total()} œufs sortis du stock` });

  protected isSelected(id: string): boolean {
    return id in this.selections();
  }

  protected toggle(c: EggCollection) {
    const sel = { ...this.selections() };
    if (c.id in sel) {
      delete sel[c.id];
    } else {
      sel[c.id] = c.available;
    }
    this.selections.set(sel);
  }

  protected onQtyChange(id: string, qty: number) {
    const sel = { ...this.selections() };
    if (qty <= 0) {
      delete sel[id];
    } else {
      sel[id] = qty;
    }
    this.selections.set(sel);
  }

  submit() {
    const type = this.type();
    if (!type || this.total() <= 0) return;
    const items = Object.entries(this.selections())
      .filter(([, q]) => q > 0)
      .map(([collectionId, quantity]) => ({ collectionId, quantity }));
    this.save.mutate({ date: this.fmt.today(), type, items }, { onSuccess: () => void this.router.navigateByUrl('/oeufs') });
  }
}
