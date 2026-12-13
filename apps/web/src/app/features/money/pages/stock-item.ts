import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import type { StockItem } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, PageHeader, Segmented, StateView, Stepper } from '../../../shared/ui';

type Detail = StockItem & { movements: Array<{ id: string; date: string; type: string; quantity: number; by: { name: string } }> };

@Component({
  selector: 'gg-stock-item',
  imports: [AuditMeta, PageHeader, Segmented, StateView, Stepper, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Article'" />
    <div class="page">
      @if (q.data(); as s) {
        <div class="card">
          <p><span class="tnum text-[32px] font-semibold">{{ s.quantity }}</span> <span class="text-text">{{ 'unit' | label: s.unit }}</span></p>
          <p class="hint mt-1">{{ s.dailyUse !== null ? 'Environ ' + s.daysLeft + ' jours au rythme actuel' : 'Pas assez de données pour estimer la durée' }} · alerte sous {{ s.threshold }}</p>
        </div>
        @if (session.canWrite()) {
          <div class="card mt-3">
            <gg-segmented [options]="[{ value: 'CONSUMPTION', label: 'Utilisé' }, { value: 'PURCHASE', label: 'Acheté' }, { value: 'LOSS', label: 'Perdu' }]" [(value)]="type" label="Mouvement" />
            <div class="mt-4 flex items-center justify-between"><span>Quantité</span><gg-stepper [(value)]="qty" [min]="1" label="Quantité" /></div>
            <button class="btn btn-primary mt-4" [disabled]="save.isPending()" (click)="move()">Enregistrer</button>
          </div>
        }
        <h2 class="section-title">Mouvements</h2>
        <div class="card-flush">
          @for (m of s.movements; track m.id) {
            <div class="row !min-h-14 text-[15px]"><span class="row-main"><span class="block font-medium">{{ m.type === 'PURCHASE' ? 'Achat' : m.type === 'CONSUMPTION' ? 'Utilisé' : m.type === 'LOSS' ? 'Perdu' : 'Correction' }}</span><span class="row-sub block">{{ fmt.day(m.date) }} · par {{ m.by.name }}</span></span><b class="tnum" [class.text-good]="m.quantity > 0">{{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}</b></div>
          }
        </div>
        <gg-audit-meta [meta]="s.meta" verb="Ajouté" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class StockItemPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<Detail>(() => ['stock-item', this.id()], () => `/stock-items/${this.id()}`);
  protected readonly type = signal<string | null>('CONSUMPTION');
  protected readonly qty = signal(1);
  protected readonly save = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/movements`, body), { success: () => 'Stock mis à jour' });
  move() {
    this.save.mutate({ date: this.fmt.today(), type: this.type(), quantity: this.qty() });
  }
}
