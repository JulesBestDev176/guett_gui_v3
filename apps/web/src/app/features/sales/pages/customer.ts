import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Customer, Order } from '@guettgui/contracts';
import { Session } from '../../../core/auth/session';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { whatsappLink } from '../data-access/sales';

@Component({
  selector: 'gg-customer',
  imports: [Pager, RouterLink, AuditMeta, Icon, PageHeader, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Client'" />
    <div class="page">
      @if (q.data(); as c) {
        <div class="card">
          <dl class="dl">
            @if (c.phone) { <dt>Telephone</dt><dd>{{ c.phone }}</dd> }
            @if (c.zone) { <dt>Quartier</dt><dd>{{ c.zone }}</dd> }
            @if (c.channelLabel) { <dt>Connu par</dt><dd>{{ c.channelLabel }}</dd> }
            <dt>Solde</dt>
            <dd [class.text-soon]="c.balanceMinor > 0" [class.text-good]="c.balanceMinor < 0">
              {{ c.balanceMinor > 0 ? 'doit ' : c.balanceMinor < 0 ? 'avance ' : '' }}{{ fmt.money(c.balanceMinor < 0 ? -c.balanceMinor : c.balanceMinor) }}
            </dd>
          </dl>
          @if (c.phone) {
            <div class="mt-4 grid grid-cols-2 gap-3">
              <a class="btn btn-primary" [href]="'tel:' + c.phone.replace(' ', '')">
                <gg-icon name="phone" [size]="20" />Appeler
              </a>
              <a class="btn btn-outline" [href]="wa(c.phone)" target="_blank" rel="noopener noreferrer">
                <gg-icon name="share" [size]="20" />WhatsApp
              </a>
            </div>
          }
        </div>

        <h2 class="section-title">Commandes <small>{{ c.ordersCount }}</small></h2>
        @if (orders.isPending()) { <gg-state kind="loading" /> } @else if (orders.data()?.length) {
          <div class="card-flush">
            @for (o of orders.data(); track o.id) {
              <a [routerLink]="['/ventes/commandes', o.id]" class="row !min-h-16">
                <span class="row-main">
                  <span class="row-title block">{{ o.code }} · {{ 'order' | label: o.status }}</span>
                  <span class="row-sub block">
                    {{ fmt.day(o.wantedOn) }}
                    @for (l of o.lines; track l.id; let last = $last) {
                      · {{ l.quantity }} {{ l.label }}@if (l.sex !== 'MIXED') { ({{ 'sex' | label: l.sex }})}@if (!last) {,}
                    }
                  </span>
                </span>
                <b class="tnum shrink-0">{{ fmt.money(o.totalMinor) }}</b>
              </a>
            }
          </div>
        } @else {
          <p class="p-4 text-detail">Aucune commande</p>
        }

        <gg-pager [page]="orders.page" [hasNext]="orders.hasNext()" [busy]="orders.isPending()" />
        @if (session.isAdmin()) {
          <button type="button" class="btn btn-outline mt-4 w-full" [disabled]="exportData.isPending()" (click)="exportData.mutate(c.id, { onSuccess: exportCustomer })">Exporter les données du client</button>
          <button type="button" class="btn btn-outline mt-2 w-full text-bad" [disabled]="anonymize.isPending()" (click)="confirmAnonymize(c)">Anonymiser le client</button>
        }
        <gg-audit-meta [meta]="c.meta" verb="Ajoute" />
      } @else if (q.isError()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button>
        </gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class CustomerPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly anonymize = command((api, id: string) => api.post(`/customers/${id}/anonymize`), { success: () => 'Client anonymisé' });
  readonly id = input.required<string>();
  protected readonly q = query<Customer & { orders: Order[] }>(() => ['customer', this.id()], () => `/customers/${this.id()}`, () => ({ includeOrders: false }));
  protected readonly orders = pagedQuery<Order>(() => ['customer-orders', this.id()], () => '/customers/' + this.id() + '/orders');
  protected readonly exportData = command((api, id: string) => api.get<Customer & { orders: Order[] }>('/customers/' + id),
    { success: () => null });

  confirmAnonymize(customer: Customer) {
    if (!this.session.isAdmin() || this.anonymize.isPending()) return;
    if (!confirm('Effacer définitivement les informations personnelles de ce client ? Ses ventes seront conservées.')) return;
    this.anonymize.mutate(customer.id, { onSuccess: () => void this.router.navigateByUrl('/clients') });
  }

  readonly exportCustomer = (customer: Customer & { orders: Order[] }) => {
    if (!this.session.isAdmin()) return;
    const { id, name, phone, zone, channelLabel, notes, balanceMinor, orders } = customer;
    const data = {
      id, name, phone, zone, channel: channelLabel, notes, balanceMinor, currency: this.fmt.currency().code,
      orders: orders.map(({ code, status, wantedOn, totalMinor, paidMinor, deliveredMinor, restMinor, lines }) => ({
        code, status, wantedOn, totalMinor, paidMinor, deliveredMinor, restMinor,
        lines: lines.map(({ label, quantity, unitPriceMinor }) => ({ label, quantity, unitPriceMinor })),
      })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `client-${id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  wa(phone: string) { return whatsappLink('Bonjour,', phone); }
}
