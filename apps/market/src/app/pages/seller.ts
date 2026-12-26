import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MarketArt, MarketColor, SellerCustomer, SellerListing, SellerOrder, SellerShop, SellerStats, ShopReview, UpdateShopInput } from '@guettgui/contracts';
import { initials } from '../core/market';
import { Load, Page } from '../core/page';
import { Session } from '../core/session';
import { Arts, asOptions, Field, Problem, Swatches, Switch } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Empty, OrderBadge, orderContent, ReviewCard, stockText, Thumb, Wait } from '../ui/parts';
import { AuditMeta, Head, Stat } from '../ui/space';
import { OrderActions } from './seller-orders';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };

@Component({
  selector: 'gm-bars',
  changeDetection: OnPush,
  template: `<div class="bars" role="img" [attr.aria-label]="summary()">@for (b of bars(); track b.month) { <div [class.strong]="$last"><span class="num" style="font-size:clamp(11px,1.2vw,15px)">{{ b.amount }}</span><i [style.height.%]="b.height"></i>{{ b.label }}</div> }</div>`,
})
export class Bars extends Page {
  readonly months = input.required<SellerStats['months']>();
  protected readonly bars = computed(() => {
    const max = Math.max(1, ...this.months().map((m) => m.amountMinor));
    return this.months().map((m) => ({ month: m.month, label: this.market.month(m.month), amount: m.amountMinor ? this.market.short(m.amountMinor) : '', full: this.market.money(m.amountMinor), height: Math.max(2, (m.amountMinor / max) * 74) }));
  });
  protected readonly summary = computed(() => this.t('sales.chart', { list: this.bars().map((b) => `${b.label} ${b.full}`).join(', ') }));
}

@Component({
  selector: 'gm-seller-home',
  imports: [RouterLink, ArtImage, Bars, Empty, Head, Icon, OrderActions, OrderBadge, Stat, Thumb, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.hello', { name: session.me()?.user?.fullName?.split(' ')?.[0] })"><div class="row"><a class="btn outline" [routerLink]="['/eleveurs', session.me()?.shop?.slug]"><gm-icon name="eye" />{{ t('seller.see') }}</a><a class="btn" routerLink="/vendeur/annonces/nouvelle"><gm-icon name="plus" />{{ t('sellerListings.add') }}</a></div></gm-head><gm-wait [of]="load" />
    @if (load.data(); as d) {
      @if (d.shop.suspendedReason !== null) { <p class="card" [style.background]="colors.rose" role="alert"><strong>{{ t('seller.suspended') }}</strong> {{ d.shop.suspendedReason }}</p> }
      @if (missing().length) { <section class="banner" [style.--c]="colors[d.shop.color]" style="min-height:220px"><gm-art [name]="d.shop.art" kind="big" /><div class="stack" style="--gap:12px;max-width:520px"><h2 style="font-size:38px">{{ missing().length > 1 ? t('seller.stepsLeft', { count: missing().length }) : t('seller.stepLeft') }}</h2>@for (s of steps(); track s.link) { <a class="row strong" style="min-height:44px;text-decoration:none" [routerLink]="s.link"><span class="avatar" style="width:34px;height:34px" [style.--c]="s.done ? '#0b3d2a' : '#fff'" [style.color]="s.done ? '#fff' : null">@if (s.done) { <gm-icon name="check" [size]="18" /> }</span>{{ s.label }}</a> }</div></section> }
      <div class="stats"><gm-stat [color]="colors.lemon" [label]="t('seller.month')" [value]="market.money(thisMonth())" link="/vendeur/ventes" /><gm-stat [color]="colors.sun" [label]="t('filter.toConfirm')" [value]="waiting().length" link="/vendeur/commandes" /><gm-stat [color]="colors.sky" [label]="t('seller.online')" [value]="online()" link="/vendeur/annonces" /><gm-stat [color]="colors.coral" [label]="d.shop.reviews ? t('seller.ratingOf', { count: d.shop.reviews }) : t('seller.rating')" [value]="d.shop.rating ? market.decimal(d.shop.rating) + ' / 5' : t('seller.notYet')" link="/vendeur/avis" /></div>
      <div class="split"><section class="card"><div class="row between"><h2>{{ waiting().length ? t('seller.waiting') : t('seller.recent') }}</h2><a class="link" routerLink="/vendeur/commandes">{{ t('filter.all') }} <gm-icon name="arrow" /></a></div>@for (o of waiting().length ? waiting() : d.orders.slice(0, 4); track o.id) { <div class="line" style="flex-wrap:wrap"><a style="flex:1 1 240px;text-decoration:none" [routerLink]="['/vendeur/commandes', o.id]"><strong>{{ o.customerName }}</strong>&ngsp;<span class="num">{{ market.money(o.totalMinor) }}</span><br /><span class="small muted">{{ content(o.lines) }}. {{ o.zoneName ?? t('order.pickup') }}</span></a>@if (o.status === 'PLACED') { <gm-order-actions [order]="o" [changed]="replace" /> } @else { <gm-order-badge [status]="o.status" /> }</div> } @empty { <gm-empty art="basket" [title]="t('orders.none')" [text]="t('seller.share')" /> }</section>
        <section class="card"><div class="row between"><h2>{{ t('seller.low') }}</h2><a class="link" routerLink="/vendeur/annonces">{{ t('space.listings') }} <gm-icon name="arrow" /></a></div>@for (l of low(); track l.id) { <a class="line" style="text-decoration:none" [routerLink]="['/vendeur/annonces', l.id]"><gm-thumb [photo]="l.photos[0]" [art]="l.art" [color]="colors[l.color]" /><div style="flex:1"><strong>{{ l.title }}</strong><br /><span class="small muted">{{ stock(l.stock) }}</span></div><gm-icon name="next" /></a> } @empty { <p class="muted">{{ t('seller.fine') }}</p> }</section></div>
      @if (sold()) { <section class="card stack"><h2>{{ t('seller.sales') }}</h2><gm-bars [months]="d.stats.months" /></section> } }`,
})
export class SellerHome extends Page {
  protected readonly session = inject(Session);
  protected readonly load = new Load(async () => {
    const [shop, orders, listings, stats] = await Promise.all([this.api.get<SellerShop>('/market/shop'), this.api.get<SellerOrder[]>('/market/shop/orders'), this.api.get<SellerListing[]>('/market/shop/listings'), this.api.get<SellerStats>('/market/shop/stats')]);
    return { shop, orders, listings, stats };
  });
  protected readonly waiting = computed(() => (this.load.data()?.orders ?? []).filter((o) => o.status === 'PLACED'));
  protected readonly online = computed(() => (this.load.data()?.listings ?? []).filter((l) => l.status === 'ACTIVE' && l.stock).length);
  protected readonly low = computed(() => (this.load.data()?.listings ?? []).filter((l) => l.status === 'ACTIVE' && l.stock < 8).sort((a, b) => a.stock - b.stock).slice(0, 4));
  protected readonly thisMonth = computed(() => this.load.data()?.stats.months.at(-1)?.amountMinor ?? 0);
  protected readonly sold = computed(() => this.load.data()?.stats.months.some((m) => m.amountMinor > 0));
  protected readonly steps = computed(() => {
    const d = this.load.data();
    return [
      { label: this.t('sellerListings.add'), link: '/vendeur/annonces/nouvelle', done: !!d?.listings.length },
      { label: this.t('seller.setZones'), link: '/vendeur/livraison', done: !!d?.shop.zones.length },
      { label: this.t('seller.describe'), link: '/vendeur/boutique', done: !!d?.shop.about },
    ];
  });
  protected readonly missing = computed(() => this.steps().filter((s) => !s.done));
  protected readonly content = orderContent;
  protected readonly stock = (n: number) => stockText(this.t, n);
  protected readonly replace = (o: SellerOrder) => this.load.data.update((d) => d && { ...d, orders: d.orders.map((x) => (x.id === o.id ? o : x)) });
}

@Component({
  selector: 'gm-seller-delivery',
  imports: [ArtImage, AuditMeta, Field, Head, Icon, Problem, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('delivery.title')" /><gm-wait [of]="load" />
    @if (load.data(); as s) { <div class="split"><section class="card"><div class="line"><div style="flex:1"><strong>{{ t('order.pickup') }}</strong><br /><span class="small muted">{{ s.city }}</span></div><strong class="num">{{ t('common.free') }}</strong></div>@for (z of s.zones; track z.id) { <div class="line"><div style="flex:1"><strong>{{ z.name }}</strong><br /><span class="small muted">{{ z.delay }}</span><br /><gm-audit-meta [meta]="z.meta" /></div><strong class="num">{{ z.feeMinor ? market.money(z.feeMinor) : t('common.free') }}</strong><button type="button" class="round" [disabled]="busy()" [attr.aria-label]="t('addresses.remove', { name: z.name })" (click)="remove(z.id)"><gm-icon name="close" /></button></div> }</section>
      <form class="card stack" (submit)="add($event)"><h2>{{ t('delivery.add') }}</h2><gm-field name="name" [label]="t('delivery.name')" [required]="true" /><gm-field name="fee" type="money" [label]="t('delivery.fee', { currency: market.config.currency.displaySymbol })" [required]="true" /><gm-field name="delay" [label]="t('delivery.delay')" [options]="delays" [value]="delays[0]!.value" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.add') }}</button></form></div>
      <div class="banner" [style.--c]="colors.sky" style="min-height:210px"><gm-art name="truck" kind="big" /><h2 style="max-width:14ch;font-size:38px">{{ t('delivery.pay') }}</h2></div> }`,
})
export class SellerDelivery extends Page {
  protected readonly load = new Load(() => this.api.get<SellerShop>('/market/shop'));
  protected readonly delays = asOptions([this.t('delay.today'), this.t('delay.d1'), this.t('delay.d2'), this.t('delay.d3')]);

  protected add(e: Event) {
    const f = this.fields(e);
    const form = e.target as HTMLFormElement;
    const feeMinor = this.market.toMinor(f['fee'] ?? '');
    if (Number.isNaN(feeMinor)) return this.problem.set(this.t('delivery.numbers'));
    void this.act(async () => {
      this.load.data.set(await this.api.post<SellerShop>('/market/shop/zones', { name: f['name'], feeMinor, delay: f['delay'] }));
      form.reset();
    }, true);
  }
  protected remove(id: string) {
    void this.act(async () => this.load.data.set(await this.api.post<SellerShop>(`/market/shop/zones/${id}/remove`)));
  }
}

@Component({
  selector: 'gm-seller-sales',
  imports: [Bars, Head, Stat, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('seller.sales')" [sub]="t('sales.counted')" /><gm-wait [of]="load" />
    @if (load.data(); as s) { <div class="stats"><gm-stat [color]="colors.lemon" [label]="t('seller.month')" [value]="market.money(s.months.at(-1)?.amountMinor ?? 0)" /><gm-stat [color]="colors.sky" [label]="t('sales.average')" [value]="s.averageOrderMinor === null ? t('seller.notYet') : market.money(s.averageOrderMinor)" /><gm-stat [color]="colors.coral" [label]="t('sales.views')" [value]="s.views" /></div><section class="card stack"><h2>{{ t('sales.months') }}</h2><gm-bars [months]="s.months" /></section>
      <section class="card stack"><h2>{{ t('sales.best') }}</h2>@for (b of s.best; track b.listingId) { <div><div class="row between"><strong>{{ b.title }}</strong><span><strong class="num">{{ market.money(b.amountMinor) }}</strong>&ngsp;<span class="small muted">{{ t('sales.sold', { count: b.quantity }) }}</span></span></div><div class="gauge" style="margin-top:8px"><i [style.width.%]="(b.amountMinor / max()) * 100"></i></div></div> } @empty { <p class="muted">{{ t('sales.none') }}</p> }</section> }`,
})
export class SellerSales extends Page {
  protected readonly load = new Load(() => this.api.get<SellerStats>('/market/shop/stats'));
  protected readonly max = computed(() => Math.max(1, ...(this.load.data()?.best ?? []).map((b) => b.amountMinor)));
}

@Component({
  selector: 'gm-seller-customers',
  imports: [Empty, Head, Icon, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('customers.title')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="card">@for (c of all; track c.phone) { <div class="line"><span class="avatar" [style.--c]="palette[$index % palette.length]">{{ letters(c.name) }}</span><div style="flex:1"><strong>{{ c.name }}</strong><br /><span class="small muted">{{ c.place }}</span></div><div style="text-align:right"><strong class="num">{{ market.money(c.amountMinor) }}</strong><br /><span class="small muted">{{ c.orders === 1 ? t('customers.order') : t('customers.orders', { count: c.orders }) }}</span></div><a class="round" [href]="'tel:' + c.phone" [attr.aria-label]="t('customers.call', { name: c.name })"><gm-icon name="phone" /></a></div> } @empty { <gm-empty art="rooster" [title]="t('customers.none')" [text]="t('customers.noneText')" /> }</div> }`,
})
export class SellerCustomers extends Page {
  protected readonly load = new Load(() => this.api.get<SellerCustomer[]>('/market/shop/customers'));
  protected readonly palette = Object.values(this.colors).slice(0, 6);
  protected readonly letters = initials;
}

@Component({
  selector: 'gm-seller-reviews',
  imports: [Empty, Head, ReviewCard, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('reviews.title')" /><gm-wait [of]="load" />@if (load.data(); as all) { @if (all.length) { <div class="farms">@for (r of all; track r.id) { <gm-review [review]="r" /> }</div> } @else { <gm-empty art="chick" [title]="t('reviews.none')" [text]="t('reviews.noneText')" /> } }`,
})
export class SellerReviews extends Page {
  protected readonly load = new Load(() => this.api.get<ShopReview[]>('/market/shop/reviews'));
}

@Component({
  selector: 'gm-seller-shop',
  imports: [RouterLink, Arts, ArtImage, AuditMeta, Field, Head, Icon, Problem, Swatches, Switch, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('shopEdit.title')"><a class="btn outline" [routerLink]="['/eleveurs', session.me()?.shop?.slug]"><gm-icon name="eye" />{{ t('shopEdit.see') }}</a></gm-head><gm-wait [of]="load" />
    @if (load.data(); as s) { <div class="banner" [style.--c]="colors[s.color]"><gm-art [name]="s.art" kind="big" /><div class="stack" style="--gap:10px;max-width:560px"><h2 style="font-size:clamp(38px,5vw,66px);overflow-wrap:anywhere">{{ s.name }}</h2><p class="strong">{{ s.about || t('shopEdit.noAbout') }}</p></div></div>
      <div class="split"><form class="card stack" style="--gap:20px" (submit)="save($event)"><gm-field name="name" [label]="t('shopEdit.name')" [required]="true" [value]="s.name" /><gm-field name="about" [label]="t('shopEdit.about')" [long]="true" [max]="1000" [value]="s.about" /><div class="two"><gm-field name="city" [label]="t('shopEdit.city')" [required]="true" [value]="s.city" /><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="s.region" /></div><gm-field name="phone" type="tel" [label]="t('shopEdit.phone')" [required]="true" [value]="market.phone(s.phone)" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.save') }}</button><gm-audit-meta [meta]="s.meta" /></form>
        <div class="stack"><section class="card stack"><h2>{{ t('shopEdit.look') }}</h2><gm-swatches [value]="s.color" [pick]="setColor" /><gm-arts [value]="s.art" [color]="s.color" [pick]="setArt" /></section>
          <section class="card stack"><h2>{{ t('shopEdit.payments') }}</h2>@for (m of market.config.paymentMethods; track m.code) { <div class="row between"><span>{{ m.label }}@if ($first) { <span class="small muted"> {{ t('shopEdit.always') }}</span> }</span><gm-switch [on]="s.paymentCodes.includes(m.code)" [label]="m.label" [disabled]="$first || busy()" [change]="payment(m.code)" /></div> }</section>
          <section class="card stack" [style.background]="s.linked ? colors.sky : '#fff'"><h2>{{ t('shopEdit.app') }}</h2><p>{{ s.linked ? t('shopEdit.linked') : t('shopEdit.alone') }}</p></section></div></div> }`,
})
export class SellerShopPage extends Page {
  protected readonly session = inject(Session);
  protected readonly load = new Load(() => this.api.get<SellerShop>('/market/shop'));
  protected readonly regions = asOptions(this.market.config.regions);
  protected readonly setColor = (color: MarketColor) => void this.change({ color });
  protected readonly setArt = (art: MarketArt) => void this.change({ art });

  protected payment(code: string) {
    return (on: boolean) => {
      const now = this.load.data()?.paymentCodes ?? [];
      void this.change({ paymentCodes: on ? [...now, code] : now.filter((c) => c !== code) });
    };
  }
  protected save(e: Event) {
    const f = this.fields(e);
    void this.change({ name: f['name'], about: f['about'], city: f['city'], region: f['region'], phone: f['phone'] }).then(async (ok) => {
      if (!ok) return;
      await this.session.reload();
      this.toast.show(this.t('common.saved'));
    });
  }
  private change(input: UpdateShopInput) {
    return this.act(async () => this.load.data.set(await this.api.patch<SellerShop>('/market/shop', input, this.load.data()?.meta.version)));
  }
}
