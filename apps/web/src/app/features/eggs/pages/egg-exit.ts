import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { EggCollection } from '@guettgui/contracts';
import { Outbox } from '../../../core/offline/outbox';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';

type ExitType = 'HOUSEHOLD' | 'LOSS' | 'EXPIRED';

/** Œufs consommés à la maison, cassés ou jetés : on prend les plus anciens d'abord. */
@Component({
  selector: 'gg-egg-exit',
  imports: [FormsModule, PageHeader, StateView, Stepper],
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
      <div class="card mt-4 py-6">
        <p class="mb-4 text-center text-[15px] text-text">Nombre d’œufs</p>
        <gg-stepper size="lg" [(value)]="qty" [max]="available()" label="Nombre d’œufs" />
        <p class="hint mt-3 text-center">{{ available() }} en stock · les plus anciens partent d’abord</p>
      </div>
      @if (stock.isPending()) { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!qty() || qty() > available() || !type() || save.isPending() || save.isSuccess()" (click)="submit()">Sortir {{ qty() }} œufs</button></div>
  `,
})
export class EggExitPage {
  private readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  protected readonly types: Option<ExitType>[] = [{ value: 'HOUSEHOLD', label: 'Mangés à la maison' }, { value: 'LOSS', label: 'Cassés / perdus' }, { value: 'EXPIRED', label: 'Trop vieux' }];
  protected readonly type = signal<ExitType | null>(null);
  protected readonly qty = signal(0);
  protected readonly stock = query<EggCollection[]>(() => ['egg-collections', 'stock'], () => '/egg-collections', () => ({ inStock: true }));
  protected readonly available = computed(() => (this.stock.data() ?? []).reduce((a, c) => a + c.available, 0));
  protected readonly save = command((_api, body: unknown) => this.outbox.send('/egg-exits', body, 'Sortie d’œufs'), { success: (result) => result.queued ? 'Sortie gardée en attente d’envoi' : `${this.qty()} œufs sortis du stock` });

  submit() {
    const type = this.type();
    if (!type || this.qty() <= 0 || this.qty() > this.available()) return;
    let rest = this.qty();
    const items = [...(this.stock.data() ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1)).flatMap((c) => {
      const q = Math.min(rest, c.available);
      rest -= q;
      return q > 0 ? [{ collectionId: c.id, quantity: q }] : [];
    });
    this.save.mutate({ date: this.fmt.today(), type, items }, { onSuccess: () => void this.router.navigateByUrl('/oeufs') });
  }
}
