import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MarketOrderStatusCode, SellerOrder } from '@guettgui/contracts';
import { nextMarketStatus } from '@guettgui/domain';
import { whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { Icon } from '../ui/icon';
import { Empty, OrderBadge, orderContent, OrderLines, OrderSteps, Wait } from '../ui/parts';
import { AuditMeta, Head } from '../ui/space';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };
const DONE: MarketOrderStatusCode[] = ['DELIVERED', 'CANCELLED'];

/** Prochaine étape d'une commande, et refus ou annulation avec un motif. */
@Component({
  selector: 'gm-order-actions',
  changeDetection: OnPush,
  host,
  template: `@if (next(); as to) { @if (refusing()) { <form class="row" style="flex:1 1 260px" (submit)="refuse($event)"><input class="input" style="flex:1 1 180px;min-height:44px" name="reason" maxlength="300" required [attr.aria-label]="t('actions.reason')" [placeholder]="t('actions.reason')" /><button class="btn mini outline" [disabled]="busy()">{{ order().status === 'PLACED' ? t('actions.refuse') : t('common.cancel') }}</button><button type="button" class="btn mini soft" (click)="refusing.set(false)">{{ t('common.back') }}</button></form> }
    @else { <div class="row"><button type="button" class="btn mini" [disabled]="busy()" (click)="move(to)">{{ label(to) }}</button><button type="button" class="btn mini outline" (click)="refusing.set(true)">{{ order().status === 'PLACED' ? t('actions.refuse') : t('common.cancel') }}</button></div> } }`,
})
export class OrderActions extends Page {
  readonly order = input.required<SellerOrder>();
  readonly changed = input.required<(o: SellerOrder) => void>();
  protected readonly refusing = signal(false);
  protected readonly next = computed(() => nextMarketStatus(this.order().status, !this.order().zoneName));

  protected label(to: MarketOrderStatusCode) {
    if (to === 'CONFIRMED') return this.t('actions.confirm');
    if (to === 'READY') return this.t('actions.ready');
    if (to === 'SHIPPED') return this.t('actions.ship');
    return this.order().zoneName ? this.t('steps.delivered') : this.t('steps.taken');
  }
  protected move(status: MarketOrderStatusCode, reason?: string) {
    void this.act(async () => {
      this.changed()(await this.api.post<SellerOrder>(`/market/shop/orders/${this.order().id}/status`, { status, ...(reason ? { reason } : {}) }));
      this.refusing.set(false);
    });
  }
  protected refuse(e: Event) {
    this.move('CANCELLED', this.fields(e)['reason']);
  }
}

@Component({
  selector: 'gm-seller-orders',
  imports: [RouterLink, Empty, Head, OrderActions, OrderBadge, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.orders')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="scroller">@for (f of filters; track f.label) { <button type="button" class="chip" [style.background]="filter() === $index ? null : '#fff'" [attr.aria-pressed]="filter() === $index" (click)="filter.set($index)">{{ f.label }} {{ all.filter(f.keep).length }}</button> }</div>
      <div class="stack" style="--gap:12px">@for (o of shown(); track o.id) { <article class="card row between" style="--gap:16px"><a style="flex:1 1 300px;text-decoration:none" [routerLink]="['/vendeur/commandes', o.id]"><div class="row"><strong style="font-size:19px">{{ o.customerName }}</strong><gm-order-badge [status]="o.status" /></div><span class="muted">{{ o.code }}, {{ market.date(o.createdAt) }}, {{ content(o.lines) }}</span></a><strong class="num" style="font-size:24px">{{ market.money(o.totalMinor) }}</strong><gm-order-actions [order]="o" [changed]="replace" /></article> } @empty { <gm-empty art="basket" [title]="t('sellerOrders.none')" [text]="t('sellerOrders.noneText')" /> }</div> }`,
})
export class SellerOrders extends Page {
  protected readonly load = new Load(() => this.api.get<SellerOrder[]>('/market/shop/orders'));
  protected readonly filter = signal(0);
  protected readonly filters: Array<{ label: string; keep: (o: SellerOrder) => boolean }> = [
    { label: this.t('filter.all'), keep: () => true }, { label: this.t('filter.toConfirm'), keep: (o) => o.status === 'PLACED' },
    { label: this.t('filter.current'), keep: (o) => o.status !== 'PLACED' && !DONE.includes(o.status) }, { label: this.t('filter.done'), keep: (o) => DONE.includes(o.status) },
  ];
  protected readonly shown = computed(() => (this.load.data() ?? []).filter(this.filters[this.filter()]!.keep));
  protected readonly content = orderContent;
  protected readonly replace = (o: SellerOrder) => this.load.data.update((l) => l?.map((x) => (x.id === o.id ? o : x)));
}

@Component({
  selector: 'gm-seller-order',
  imports: [RouterLink, AuditMeta, Head, Icon, OrderActions, OrderBadge, OrderLines, OrderSteps, Wait],
  changeDetection: OnPush,
  host,
  template: `<a class="link" style="align-self:flex-start" routerLink="/vendeur/commandes"><gm-icon name="back" />{{ t('space.orders') }}</a><gm-wait [of]="load" />
    @if (load.data(); as o) { <gm-head [title]="o.code" [sub]="t('sellerOrder.received', { date: market.date(o.createdAt) })"><gm-order-badge [status]="o.status" /></gm-head><div class="split"><div class="stack"><section class="card"><h2>{{ t('sellerOrder.prepare') }}</h2><gm-order-lines [order]="o" /></section>@if (o.status !== 'DELIVERED' && o.status !== 'CANCELLED') { <section class="card stack"><h2>{{ t('sellerOrder.now') }}</h2><gm-order-actions [order]="o" [changed]="set" /></section> }</div>
      <div class="stack"><section class="card stack" style="--gap:12px"><h2>{{ o.customerName }}</h2><p>{{ o.zoneName ? o.address + ', ' + o.region : t('sellerOrder.pickup') }}</p>@if (o.note) { <p class="card" [style.background]="colors.sun">{{ o.note }}</p> }<div class="row"><a class="btn mini" [href]="'tel:' + o.phone"><gm-icon name="phone" />{{ t('common.call') }}</a><a class="btn mini soft" [href]="wa(o.phone)" target="_blank" rel="noopener"><gm-icon name="message" />WhatsApp</a></div></section><section class="card"><gm-order-steps [order]="o" /><gm-audit-meta [meta]="o.meta" /></section></div></div> }`,
})
export class SellerOrderPage extends Page {
  readonly id = input.required<string>();
  protected readonly load = new Load<SellerOrder | undefined>(async () => {
    const all = await this.api.get<SellerOrder[]>('/market/shop/orders');
    const found = all.find((o) => o.id === this.id());
    if (!found) await this.router.navigateByUrl('/vendeur/commandes', { replaceUrl: true });
    return found;
  });
  protected readonly wa = whatsapp;
  protected readonly set = (o: SellerOrder) => this.load.data.set(o);
}
