import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { EggCollection } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';

type ExitType = 'HOUSEHOLD' | 'LOSS' | 'EXPIRED';

/** Œufs consommés à la maison, cassés ou jetés : on prend les plus anciens d'abord. */
@Component({
  selector: 'gg-egg-exit',
  imports: [Chips, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Sortir des œufs" />
    <div class="page !pb-40">
      <span class="label">Pourquoi ?</span>
      <gg-chips [options]="types" [(value)]="type" label="Motif" />
      <div class="card mt-4 py-6">
        <p class="mb-4 text-center text-[15px] text-text">Nombre d’œufs</p>
        <gg-stepper size="lg" [(value)]="qty" [max]="available()" label="Nombre d’œufs" />
        <p class="hint mt-3 text-center">{{ available() }} en stock · les plus anciens partent d’abord</p>
      </div>
      @if (stock.isPending()) { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!qty() || !type() || save.isPending()" (click)="submit()">Sortir {{ qty() }} œufs</button></div>
  `,
})
export class EggExitPage {
  private readonly fmt = inject(Format);
  private readonly router = inject(Router);
  protected readonly types: Option<ExitType>[] = [{ value: 'HOUSEHOLD', label: 'Mangés à la maison' }, { value: 'LOSS', label: 'Cassés / perdus' }, { value: 'EXPIRED', label: 'Trop vieux' }];
  protected readonly type = signal<ExitType | null>('HOUSEHOLD');
  protected readonly qty = signal(0);
  protected readonly stock = query<EggCollection[]>(() => ['egg-collections', 'stock'], () => '/egg-collections', () => ({ inStock: true }));
  protected readonly available = computed(() => (this.stock.data() ?? []).reduce((a, c) => a + c.available, 0));
  protected readonly save = command((api, body: unknown) => api.post('/egg-exits', body), { success: () => `${this.qty()} œufs sortis du stock` });

  submit() {
    let rest = this.qty();
    const items = [...(this.stock.data() ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1)).flatMap((c) => {
      const q = Math.min(rest, c.available);
      rest -= q;
      return q > 0 ? [{ collectionId: c.id, quantity: q }] : [];
    });
    this.save.mutate({ date: this.fmt.today(), type: this.type(), items }, { onSuccess: () => void this.router.navigateByUrl('/oeufs') });
  }
}
