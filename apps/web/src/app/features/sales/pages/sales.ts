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
    <gg-page-header title="Ventes" [main]="true">
      <a hero routerLink="/ventes/disponibilites" class="btn btn-now mt-5 !min-h-14 w-full !rounded-[20px]">Voir ce que je peux vendre</a>
    </gg-page-header>
    <div class="page">
      @if (session.canWrite()) {
        <a routerLink="/ventes/commandes/nouvelle" class="btn btn-primary !min-h-14"><gg-icon name="plus" [size]="22" [stroke]="2.25" />Nouvelle commande</a>
      }

      <nav class="mt-3 grid grid-cols-2 gap-3" aria-label="Clients et prix">
        <a routerLink="/clients" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="users" [size]="23" /></span>Clients</a>
        <a routerLink="/ventes/prix" class="card flex items-center gap-3 font-semibold no-underline"><span class="tile"><gg-icon name="money" [size]="23" /></span>Prix</a>
      </nav>

      <h2 class="section-title">Commandes</h2>
      <div><gg-segmented [options]="[{ value: 'open', label: 'En cours' }, { value: 'done', label: 'Livrées' }, { value: 'cancelled', label: 'Annulées' }]" [(value)]="status" label="Commandes" /></div>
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
