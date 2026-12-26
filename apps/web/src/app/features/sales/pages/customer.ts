import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Customer, Order } from '@guettgui/contracts';
import { Session } from '../../../core/auth/session';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, Avatar, Icon, PageHeader, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { orderSummary, productArt, whatsappLink } from '../data-access/sales';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-customer',
  imports: [Art, AuditMeta, Avatar, Icon, LabelPipe, PageHeader, Pager, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? tr('common.customer')" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      @if (q.data(); as c) {
        <section class="hero">
          <gg-avatar [name]="c.name" [size]="46" class="mb-3" />
          <p class="hero-value !text-[34px]">{{ fmt.money(abs(c.balanceMinor)) }}</p>
          <p class="hero-sub">{{ c.balanceMinor > 0 ? tr('common.toCollectWord') : c.balanceMinor < 0 ? tr('pages.customer.ahead') : tr('pages.customer.nothingDue') }}{{ c.phone ? ', ' + fmt.ltr(c.phone) : '' }}</p>
        </section>

        <div class="actions">
          @if (payable(); as o) { @if (session.canWrite()) { <a [routerLink]="['/ventes/commandes', o.id]" [queryParams]="{ action: 'payer' }" class="action"><span class="tile"><gg-icon name="cash" [size]="21" /></span>{{ tr('common.payment') }}</a> } }
          @if (c.phone) {
            <a class="action" [href]="wa(c.phone)" target="_blank" rel="noopener noreferrer"><span class="tile"><gg-icon name="speak" [size]="21" /></span>{{ tr('common.whatsapp') }}</a>
            <a class="action" [href]="'tel:' + c.phone.replaceAll(' ', '')"><span class="tile"><gg-icon name="phone" [size]="21" /></span>{{ tr('common.call') }}</a>
          }
        </div>
        <dl class="facts">
          <div><dt>{{ tr('common.orders') }}</dt><dd>{{ c.ordersCount }}</dd></div>
          @if (c.zone) { <div><dt>{{ tr('pages.customer.area') }}</dt><dd>{{ c.zone }}</dd></div> }
          @if (c.channelLabel) { <div><dt>{{ tr('pages.customer.knownBy') }}</dt><dd>{{ serverText(c.channelLabel) }}</dd></div> }
        </dl>

        <h2 class="section-title">{{ tr('common.orders') }}</h2>
        @if (orders.isPending()) { <gg-state kind="loading" /> } @else if (orders.data()?.length) {
          <div class="card-flush">
            @for (o of orders.data(); track o.id) {
              <a [routerLink]="['/ventes/commandes', o.id]" class="row">
                <span class="tile"><gg-art [name]="productArt(o.lines[0]?.product)" [size]="30" /></span>
                <span class="row-main"><span class="row-title block">{{ orderSummary(o) }}</span><span class="row-sub block tnum">{{ fmt.day(o.wantedOn, { relative: false }) }}, {{ fmt.money(o.totalMinor) }}</span></span>
                <span class="badge shrink-0" [class.badge-bad]="o.isLate" [class.badge-good]="o.status === 'DELIVERED'">{{ o.isLate ? tr('common.late') : ('order' | label: o.status) }}</span>
                <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
              </a>
            }
          </div>
        } @else { <gg-state [title]="tr('common.noOrder')" icon="calendar" /> }

        <gg-pager [page]="orders.page" [hasNext]="orders.hasNext()" [busy]="orders.isPending()" />
        @if (session.isAdmin()) {
          <button type="button" class="btn btn-outline mt-5 w-full" [disabled]="exportData.isPending()" (click)="exportData.mutate(c.id, { onSuccess: exportCustomer })">{{ tr('pages.customer.export') }}</button>
          <button type="button" class="btn btn-danger mt-2 w-full" [disabled]="anonymize.isPending()" (click)="confirmAnonymize(c)">{{ tr('pages.customer.anonymize') }}</button>
        }
        <gg-audit-meta [meta]="c.meta" [verb]="tr('common.added')" />
      } @else if (q.isError()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button>
        </gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite() && q.data()) { <div class="bottom-bar"><a routerLink="/ventes/commandes/nouvelle" [queryParams]="{ client: id() }" class="btn btn-primary">{{ tr('common.newOrder') }}</a></div> }
  `,
})
export class CustomerPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly anonymize = command((api, id: string) => api.post(`/customers/${id}/anonymize`), { success: () => tr('pages.customer.anonymized') });
  readonly id = input.required<string>();
  protected readonly q = query<Customer & { orders: Order[] }>(() => ['customer', this.id()], () => `/customers/${this.id()}`, () => ({ includeOrders: false }));
  protected readonly orders = pagedQuery<Order>(() => ['customer-orders', this.id()], () => '/customers/' + this.id() + '/orders');
  /** Première commande qui reste à payer : le paiement s'enregistre toujours sur une commande. */
  protected readonly payable = computed(() => (this.orders.data() ?? []).find((o) => o.restMinor > 0 && o.status !== 'CANCELLED'));
  protected readonly orderSummary = orderSummary;
  protected readonly productArt = productArt;
  protected readonly abs = Math.abs;
  protected readonly exportData = command((api, id: string) => api.get<Customer & { orders: Order[] }>('/customers/' + id),
    { success: () => null });

  confirmAnonymize(customer: Customer) {
    if (!this.session.isAdmin() || this.anonymize.isPending()) return;
    if (!confirm(tr('pages.customer.anonymizeConfirm'))) return;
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

  wa(phone: string) { return whatsappLink(tr('pages.customer.hello'), phone); }
}
