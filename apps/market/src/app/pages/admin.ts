import { ChangeDetectionStrategy, Component, computed, Directive, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminListing, AdminMarketOverview, AdminMessage, AdminShop, MarketOrderView, Page as Results, SellerCustomer } from '@guettgui/contracts';
import { initials, whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { Icon } from '../ui/icon';
import { Empty, OrderBadge, Pager, stockText, Thumb, Wait } from '../ui/parts';
import { Head, Stat } from '../ui/space';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };

/** Boutiques que l'équipe n'a pas encore contrôlées. */
@Component({
  selector: 'gm-pending',
  imports: [RouterLink, Thumb],
  changeDetection: OnPush,
  host,
  template: `@for (s of shops(); track s.id) { <div class="line" style="flex-wrap:wrap"><gm-thumb [photo]="null" [art]="s.art" [color]="colors[s.color]" /><div style="flex:1 1 200px"><a class="strong" [routerLink]="['/eleveurs', s.slug]">{{ s.name }}</a><br /><span class="small muted">{{ s.ownerName }}, {{ s.region }}, {{ market.phone(s.phone) }}. {{ t('admin.on', { date: market.date(s.createdAt) }) }}</span></div><div class="row"><button type="button" class="btn mini" [disabled]="busy()" (click)="review(s, true)">{{ t('admin.verify') }}</button><button type="button" class="btn mini outline" [disabled]="busy()" (click)="review(s, false)">{{ t('admin.skip') }}</button></div></div> } @empty { <p class="muted">{{ t('admin.noPending') }}</p> }`,
})
export class PendingShops extends Page {
  readonly shops = input.required<AdminShop[]>();
  readonly done = input.required<() => void>();
  protected review(s: AdminShop, verified: boolean) {
    void this.act(async () => { await this.api.post(`/market/admin/shops/${s.id}/review`, { verified }); this.done()(); });
  }
}

@Component({
  selector: 'gm-admin-home',
  imports: [Head, PendingShops, Stat, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('admin.today')" /><gm-wait [of]="load" />
    @if (load.data(); as o) { <div class="stats"><gm-stat [color]="colors.sun" [label]="t('admin.toCheck')" [value]="o.pending.length" link="/admin/eleveurs" /><gm-stat [color]="colors.sky" [label]="t('space.farmers')" [value]="o.shops" link="/admin/eleveurs" /><gm-stat [color]="colors.lemon" [label]="t('space.listings')" [value]="o.listings" link="/admin/annonces" /><gm-stat [color]="colors.coral" [label]="t('admin.volume')" [value]="market.money(o.amountMinor)" link="/admin/commandes" /><gm-stat [color]="colors.rose" [label]="t('admin.unread')" [value]="o.messages" link="/admin/messages" /></div>
      <div class="split"><section class="card"><h2>{{ t('admin.newShops') }}</h2><gm-pending [shops]="o.pending" [done]="again" /></section><section class="card stack"><h2>{{ t('admin.byShop') }}</h2>@for (s of o.top; track s.id) { <div><div class="row between"><span class="strong">{{ s.name }}</span><span class="num">{{ market.money(s.amountMinor) }}</span></div><div class="gauge" style="margin-top:6px"><i style="background:#2f6fdb" [style.width.%]="(s.amountMinor / max()) * 100"></i></div></div> } @empty { <p class="muted">{{ t('buyer.noOrder') }}</p> }</section></div> }`,
})
export class AdminHome extends Page {
  protected readonly load = new Load(() => this.api.get<AdminMarketOverview>('/market/admin/overview'));
  protected readonly max = computed(() => Math.max(1, ...(this.load.data()?.top ?? []).map((s) => s.amountMinor)));
  protected readonly again = () => void this.load.run();
}

/** Liste cherchée et paginée par l'API. */
@Directive()
abstract class AdminList<T extends { id: string }> extends Page {
  protected abstract readonly path: string;
  private word = '';
  private timer = 0;
  protected readonly page = signal(1);
  protected readonly load: Load<Results<T>> = new Load(() => this.api.get<Results<T>>(this.path, { q: this.word, page: this.page() }), false);

  protected search(word: string) {
    this.word = word;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.page.set(1); void this.load.run(); }, 250);
  }
  protected readonly turn = (p: number) => { this.page.set(p); void this.load.run(); };
  protected readonly again = () => void this.load.run();
  protected replace(item: T) {
    this.load.data.update((p) => p && { ...p, items: p.items.map((x) => (x.id === item.id ? item : x)) });
  }
}
@Component({
  selector: 'gm-admin-search',
  changeDetection: OnPush,
  host,
  template: `<label class="field" for="q" style="max-width:420px"><span class="sr-only">{{ t('common.search') }}</span><input id="q" type="search" [placeholder]="t('admin.searchHint')" style="background:#fff" (input)="typed($event)" /></label>`,
})
export class AdminSearch extends Page {
  readonly wordChange = output<string>();
  protected typed(e: Event) {
    this.wordChange.emit((e.target as HTMLInputElement).value.trim());
  }
}

@Component({
  selector: 'gm-admin-shops',
  imports: [RouterLink, AdminSearch, Head, Icon, Pager, PendingShops, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.farmers')" />@if (pending.data(); as o) { @if (o.pending.length) { <section class="card"><h2>{{ t('admin.newShops') }}</h2><gm-pending [shops]="o.pending" [done]="refresh" /></section> } }<gm-admin-search (wordChange)="search($event)" /><gm-wait [of]="load" />
    @if (load.data(); as p) { <div class="card"><table class="table"><thead><tr><th scope="col">{{ t('admin.shop') }}</th><th scope="col">{{ t('common.region') }}</th><th scope="col">{{ t('space.listings') }}</th><th scope="col">{{ t('admin.account') }}</th><th scope="col">{{ t('admin.state') }}</th></tr></thead><tbody>@for (s of p.items; track s.id) { <tr><td><a class="strong" [routerLink]="['/eleveurs', s.slug]">{{ s.name }}</a>@if (s.verified) { <gm-icon name="shield" [size]="16" /> }<br /><span class="small muted">{{ s.ownerName }}, {{ market.phone(s.phone) }}</span></td><td>{{ s.region }}</td><td>{{ s.listings }}</td><td>{{ s.marketOnly ? t('admin.only') : t('admin.both') }}</td>
      <td>@if (s.suspendedReason !== null) { <button type="button" class="btn mini outline" [disabled]="busy()" (click)="resume(s)">{{ t('admin.resume') }}</button> } @else if (asking() === s.id) { <form class="row" (submit)="suspend($event, s)"><input class="input" style="min-height:44px;width:180px" name="reason" required minlength="3" maxlength="300" [attr.aria-label]="t('admin.reason')" [placeholder]="t('admin.reason')" /><button class="btn mini" [disabled]="busy()">{{ t('admin.suspend') }}</button></form> } @else { <div class="row">@if (s.reviewed && !s.verified) { <button type="button" class="btn mini soft" [disabled]="busy()" (click)="verify(s)">{{ t('admin.verify') }}</button> }<button type="button" class="btn mini soft" (click)="asking.set(s.id)">{{ t('admin.suspend') }}</button></div> }</td></tr> }</tbody></table></div><gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }`,
})
export class AdminShops extends AdminList<AdminShop> {
  protected readonly path = '/market/admin/shops';
  protected readonly pending = new Load(() => this.api.get<AdminMarketOverview>('/market/admin/overview'));
  protected readonly asking = signal('');
  constructor() { super(); this.again(); }
  protected readonly refresh = () => { void this.pending.run(); this.again(); };
  private change(s: AdminShop, action: string, body: unknown) {
    void this.act(async () => { this.replace(await this.api.post<AdminShop>(`/market/admin/shops/${s.id}/${action}`, body)); this.asking.set(''); });
  }
  protected suspend(e: Event, s: AdminShop) { this.change(s, 'suspend', { reason: this.fields(e)['reason'] }); }
  protected resume(s: AdminShop) { this.change(s, 'resume', {}); }
  protected verify(s: AdminShop) { this.change(s, 'review', { verified: true }); }
}

@Component({
  selector: 'gm-admin-listings',
  imports: [RouterLink, AdminSearch, Head, Pager, Thumb, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.listings')" /><gm-admin-search (wordChange)="search($event)" /><gm-wait [of]="load" />
    @if (load.data(); as p) { <div class="card"><table class="table"><thead><tr><th scope="col">{{ t('admin.listing') }}</th><th scope="col">{{ t('admin.farmer') }}</th><th scope="col">{{ t('admin.price') }}</th><th scope="col">{{ t('admin.stock') }}</th><th scope="col">{{ t('admin.state') }}</th></tr></thead><tbody>@for (l of p.items; track l.id) { <tr><td><div class="row" style="flex-wrap:nowrap"><gm-thumb [photo]="l.photos[0]" [art]="l.art" [color]="colors[l.color]" /><a class="strong" [routerLink]="['/annonces', l.id]">{{ l.title }}</a></div></td><td>{{ l.shop.name }}</td><td><strong class="num">{{ market.money(l.priceMinor) }}</strong></td><td>{{ stock(l.stock) }}</td><td><button type="button" class="btn mini soft" [disabled]="busy()" (click)="block(l)">{{ l.status === 'BLOCKED' ? t('admin.putBack') : t('admin.remove') }}</button></td></tr> }</tbody></table></div><gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }`,
})
export class AdminListings extends AdminList<AdminListing> {
  protected readonly path = '/market/admin/listings';
  protected readonly stock = (n: number) => stockText(this.t, n);
  constructor() { super(); this.again(); }
  protected block(l: AdminListing) {
    void this.act(async () => this.replace(await this.api.post<AdminListing>(`/market/admin/listings/${l.id}/block`, { blocked: l.status !== 'BLOCKED' })));
  }
}

@Component({
  selector: 'gm-admin-orders',
  imports: [AdminSearch, Head, OrderBadge, Pager, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.orders')" /><gm-admin-search (wordChange)="search($event)" /><gm-wait [of]="load" />
    @if (load.data(); as p) { <div class="card"><table class="table"><thead><tr><th scope="col">{{ t('admin.number') }}</th><th scope="col">{{ t('admin.buyer') }}</th><th scope="col">{{ t('admin.farmer') }}</th><th scope="col">{{ t('cart.total') }}</th><th scope="col">{{ t('admin.state') }}</th></tr></thead><tbody>@for (o of p.items; track o.id) { <tr><td><strong>{{ o.code }}</strong><br /><span class="small muted">{{ market.date(o.createdAt) }}</span></td><td>{{ o.customerName }}<br /><span class="small muted">{{ market.phone(o.phone) }}</span></td><td>{{ o.shop.name }}</td><td><strong class="num">{{ market.money(o.totalMinor) }}</strong></td><td><gm-order-badge [status]="o.status" /></td></tr> }</tbody></table></div><gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }`,
})
export class AdminOrders extends AdminList<MarketOrderView> {
  protected readonly path = '/market/admin/orders';
  constructor() { super(); this.again(); }
}

@Component({
  selector: 'gm-admin-buyers',
  imports: [Head, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.buyers')" [sub]="t('admin.buyersSub')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="card"><table class="table"><thead><tr><th scope="col">{{ t('addresses.name') }}</th><th scope="col">{{ t('common.region') }}</th><th scope="col">{{ t('space.orders') }}</th><th scope="col">{{ t('cart.total') }}</th></tr></thead><tbody>@for (b of all; track b.phone) { <tr><td><strong>{{ b.name }}</strong><br /><span class="small muted">{{ market.phone(b.phone) }}</span></td><td>{{ b.place }}</td><td>{{ b.orders }}</td><td><strong class="num">{{ market.money(b.amountMinor) }}</strong></td></tr> }</tbody></table></div> }`,
})
export class AdminBuyers extends Page {
  protected readonly load = new Load(() => this.api.get<SellerCustomer[]>('/market/admin/buyers'));
}

@Component({
  selector: 'gm-admin-messages',
  imports: [Empty, Head, Icon, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('admin.messages')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="card">@for (m of all; track m.id) { <div class="line" style="flex-wrap:wrap"><span class="avatar">{{ letters(m.name) }}</span><div style="flex:1 1 240px"><strong>{{ m.name }}</strong>&ngsp;<span class="small muted">{{ m.subject }}, {{ market.date(m.createdAt) }}</span><p style="white-space:pre-line">{{ m.body }}</p></div><div class="row"><a class="btn mini soft" [href]="wa(m.phone)" target="_blank" rel="noopener"><gm-icon name="message" />{{ t('admin.reply') }}</a>@if (!m.handled) { <button type="button" class="btn mini" [disabled]="busy()" (click)="handle(m)">{{ t('admin.handled') }}</button> }</div></div> } @empty { <gm-empty art="goat" [title]="t('admin.noMessage')" /> }</div> }`,
})
export class AdminMessages extends Page {
  protected readonly load = new Load(() => this.api.get<AdminMessage[]>('/market/admin/messages'));
  protected readonly letters = initials;
  protected readonly wa = whatsapp;
  protected handle(m: AdminMessage) {
    void this.act(async () => this.load.data.set(await this.api.post<AdminMessage[]>(`/market/admin/messages/${m.id}/handle`)));
  }
}
