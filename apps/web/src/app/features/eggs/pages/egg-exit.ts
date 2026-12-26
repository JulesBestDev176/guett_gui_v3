import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { EggCollection } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { Outbox } from '../../../core/offline/outbox';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';

type ExitType = 'HOUSEHOLD' | 'LOSS' | 'EXPIRED' | 'SOFT_SHELL' | 'CRACKED' | 'SMALL' | 'DIRTY' | 'DEFORMED' | 'GIFT' | 'OTHER';

/** Sortie d'œufs : l'utilisateur choisit la collecte et la quantité. */
@Component({
  selector: 'gg-egg-exit',
  imports: [Art, Chips, DateField, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Sortir des œufs" />
    <div class="page !pb-40">
      <span class="label">Pourquoi ?</span>
      <gg-chips [options]="types" [(value)]="type" label="Motif de sortie" />

      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (inStock().length) {
        <h2 class="section-title">Quels œufs ? <small>les plus anciens d’abord</small></h2>
        <div class="card-flush">
          @for (c of inStock(); track c.id) {
            <div class="row">
              <span class="tile"><gg-art name="egg" [size]="26" /></span>
              <span class="row-main">
                <span class="row-title block">{{ fmt.day(c.date, { relative: false }) }}</span>
                <span class="row-sub block">{{ c.poolCode }}, {{ c.ageDays }} j</span>
                <span class="row-sub block tnum">{{ c.available }} en stock</span>
              </span>
              <gg-stepper [value]="selections()[c.id] ?? 0" [max]="c.available" [label]="'Œufs du ' + fmt.day(c.date, { relative: false }) + ', ' + c.poolCode" (valueChange)="onQtyChange(c.id, $event)" />
            </div>
          }
        </div>
        <gg-date-field class="mt-3" label="Date" [(value)]="date" [min]="minDate()" [max]="fmt.today()" />
      } @else {
        <gg-state title="Aucun œuf en stock" icon="egg" message="Les collectes disponibles apparaîtront ici." />
      }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!canSubmit()" (click)="submit()">{{ total() ? 'Sortir ' + total() + (total() > 1 ? ' œufs' : ' œuf') : 'Sortir des œufs' }}</button></div>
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
  protected readonly date = signal<LocalDate>(this.fmt.today());
  /** Des œufs ne sortent pas du stock avant d'avoir été ramassés. */
  protected readonly minDate = computed(() => this.inStock().reduce<LocalDate | null>((last, c) => (c.id in this.selections() && (!last || c.date > last) ? c.date : last), null));
  protected readonly canSubmit = computed(() => !!this.type() && this.total() > 0 && this.date() >= (this.minDate() ?? '') && !this.save.isPending() && !this.save.isSuccess());
  protected readonly save = command((_api, body: unknown) => this.outbox.send('/egg-exits', body, `Sortie d'œufs`), { success: (result) => result.queued ? `Sortie gardée en attente d'envoi` : `${this.total()} œufs sortis du stock` });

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
    this.save.mutate({ date: this.date(), type, items }, { onSuccess: () => void this.router.navigateByUrl('/oeufs') });
  }
}
