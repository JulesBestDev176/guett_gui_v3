import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Order } from '@guettgui/contracts';
import { pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Icon, PageHeader, Segmented, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-sales',
  imports: [Pager, RouterLink, Icon, PageHeader, Segmented, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Ventes" [main]="true" />
    <div class="page">
      @if (session.canWrite()) {
        <a routerLink="/ventes/commandes/nouvelle" class="btn btn-primary !min-h-14"><gg-icon name="plus" [size]="22" [stroke]="2.25" />Nouvelle commande</a>
      }

      <a routerLink="/ventes/disponibilites" class="card mt-3 flex items-center gap-3 no-underline">
        <span class="tile !size-10"><gg-icon name="share" [size]="20" /></span>
        <span class="flex-1"><span class="row-title block">Disponibilités</span><span class="row-sub block">Voir ce qui est vendable cette semaine</span></span>
        <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
      </a>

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
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
  `,
})
export class SalesPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly status = signal<string | null>('open');
  protected readonly q = pagedQuery<Order>(() => ['orders', this.status()], () => '/orders', () => ({ status: this.status() }));
  summary(o: Order) {
    return o.lines.map((l) => `${l.quantity} ${l.label}`).join(', ');
  }
}
