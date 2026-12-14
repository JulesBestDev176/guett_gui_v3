import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Order } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Segmented, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-sales',
  imports: [RouterLink, Icon, PageHeader, Segmented, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Ventes" [main]="true" />
    <div class="page">
      @if (session.canWrite()) {
        <div class="grid grid-cols-2 gap-3">
          <a routerLink="/ventes/rapide" class="choice !items-center !text-center"><gg-icon name="cash" badge="plus" [size]="28" /><b>Vente rapide</b></a>
          <a routerLink="/ventes/commandes/nouvelle" class="choice !items-center !text-center"><gg-icon name="calendar" badge="plus" [size]="28" /><b>Commande</b></a>
        </div>
      }
      <a routerLink="/ventes/disponibilites" class="card mt-3 flex items-center gap-3"><gg-icon name="share" /><span class="flex-1 font-medium">Disponibilités de la semaine</span><gg-icon name="chevron" [size]="20" color="var(--color-dash)" /></a>

      <div class="mt-5"><gg-segmented [options]="[{ value: 'open', label: 'En cours' }, { value: 'done', label: 'Livrées' }, { value: 'cancelled', label: 'Annulées' }]" [(value)]="status" label="Commandes" /></div>
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state title="Aucune commande" icon="calendar" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (o of q.data(); track o.id) {
            <a [routerLink]="['/ventes/commandes', o.id]" class="row">
              <span class="row-main">
                <span class="row-title block">{{ o.customerName }}</span>
                <span class="row-sub block">{{ summary(o) }} · {{ fmt.day(o.wantedOn) }}</span>
              </span>
              <span class="flex flex-col items-end gap-1">
                <b class="tnum">{{ fmt.money(o.totalMinor) }}</b>
                @if (o.isLate) { <span class="badge badge-bad">Retard</span> }
                @else if (o.restMinor > 0 && o.status !== 'CANCELLED') { <span class="text-[13px] text-soon">reste {{ fmt.money(o.restMinor) }}</span> }
                @else { <span class="text-[13px] text-detail">{{ 'order' | label: o.status }}</span> }
              </span>
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class SalesPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly status = signal<string | null>('open');
  protected readonly q = query<Order[]>(() => ['orders', this.status()], () => '/orders', () => ({ status: this.status() }));
  summary(o: Order) {
    return o.lines.map((l) => `${l.quantity} ${l.label}`).join(', ');
  }
}
