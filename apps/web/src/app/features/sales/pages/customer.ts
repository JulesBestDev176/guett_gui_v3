import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Customer, Order } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';
import { whatsappLink } from '../data-access/sales';

@Component({
  selector: 'gg-customer',
  imports: [RouterLink, AuditMeta, Icon, PageHeader, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Client'" />
    <div class="page">
      @if (q.data(); as c) {
        <div class="card">
          <dl class="dl">
            <dt>Téléphone</dt><dd>{{ c.phone ?? '—' }}</dd>
            <dt>Quartier</dt><dd>{{ c.zone ?? '—' }}</dd>
            <dt>Nous a connus par</dt><dd>{{ c.channelLabel ?? '—' }}</dd>
            <dt>Solde</dt><dd [class.text-soon]="c.balanceMinor > 0" [class.text-good]="c.balanceMinor < 0">{{ c.balanceMinor > 0 ? 'doit ' : c.balanceMinor < 0 ? 'avance ' : '' }}{{ fmt.money(c.balanceMinor < 0 ? -c.balanceMinor : c.balanceMinor) }}</dd>
          </dl>
          @if (c.phone) {
            <div class="mt-4 flex gap-2">
              <a class="btn btn-outline flex-1" [href]="'tel:' + c.phone"><gg-icon name="phone" [size]="20" />Appeler</a>
              <a class="btn btn-outline flex-1" [href]="wa(c.phone)" target="_blank" rel="noopener"><gg-icon name="share" [size]="20" />WhatsApp</a>
            </div>
          }
        </div>
        <h2 class="section-title">Commandes <small>{{ c.ordersCount }}</small></h2>
        <div class="card-flush">
          @for (o of c.orders; track o.id) {
            <a [routerLink]="['/ventes/commandes', o.id]" class="row">
              <span class="row-main"><span class="row-title block">{{ o.code }}</span><span class="row-sub block">{{ fmt.day(o.wantedOn) }} · {{ 'order' | label: o.status }}</span></span>
              <b class="tnum">{{ fmt.money(o.totalMinor) }}</b>
            </a>
          } @empty { <p class="p-4 text-detail">Aucune commande</p> }
        </div>
        <gg-audit-meta [meta]="c.meta" verb="Ajouté" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class CustomerPage {
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<Customer & { orders: Order[] }>(() => ['customer', this.id()], () => `/customers/${this.id()}`);
  wa(phone: string) {
    return whatsappLink('Bonjour,', phone);
  }
}
