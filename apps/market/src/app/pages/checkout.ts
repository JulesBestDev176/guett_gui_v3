import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BuyerPage, CheckoutInput, MarketOrderView } from '@guettgui/contracts';
import { Cart, type CartGroup } from '../core/cart';
import { Load, Page } from '../core/page';
import { Orders } from '../core/orders';
import { Session } from '../core/session';
import { asOptions, Field, Problem } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Empty, OrderBadge, orderContent, OrderLines, OrderSteps, Thumb, Wait } from '../ui/parts';

const OnPush = ChangeDetectionStrategy.OnPush;

@Component({
  selector: 'gm-summary',
  changeDetection: OnPush,
  host: { class: 'sticky' },
  template: `<aside class="card stack" [attr.aria-label]="t('cart.total')">@for (g of cart.groups(); track g.shop.id) { <div class="line" style="padding:4px 0;border:0"><span>{{ g.shop.name }}</span><strong class="num">{{ market.money(g.total) }}</strong></div> }
    <div class="line" style="border-top:2px solid var(--ink)"><strong style="font-size:20px">{{ t('cart.total') }}</strong><strong class="num" style="font-size:32px">{{ market.money(cart.total()) }}</strong></div><ng-content />
    <p class="small muted">{{ cart.groups().length > 1 ? t('cart.several', { count: cart.groups().length }) : t('cart.single') }}</p></aside>`,
})
export class Summary extends Page {
  protected readonly cart = inject(Cart);
}

@Component({
  selector: 'gm-empty-cart',
  imports: [RouterLink, Empty],
  changeDetection: OnPush,
  template: `<gm-empty [main]="true" art="basket" [title]="t('cart.empty')" [text]="t('cart.emptyText')"><a class="btn" routerLink="/annonces">{{ t('cart.browse') }}</a></gm-empty>`,
})
export class EmptyCart extends Page {}

@Component({
  selector: 'gm-cart',
  imports: [RouterLink, EmptyCart, Icon, Summary, Thumb, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:26px;padding-block:20px 90px"><gm-wait [of]="load" />
    @if (load.data() !== undefined) { @if (cart.groups().length) { <h1>{{ t('cart.title') }}</h1>
      @if (load.data()) { <p class="card" [style.background]="colors.sun" role="status">{{ t('cart.changed') }}</p> }
      <div class="columns"><div class="stack">@for (g of cart.groups(); track g.shop.id) { <section class="card white stack"><div class="row between"><h2 style="font-size:28px">{{ g.shop.name }}</h2><a class="link small" [routerLink]="['/eleveurs', g.shop.slug]">{{ t('listing.farm') }}</a></div>
        <div>@for (l of g.lines; track l.listing.id) { <div class="line cart-line"><a [routerLink]="['/annonces', l.listing.id]" [attr.aria-label]="l.listing.title"><gm-thumb [photo]="l.listing.photos[0]" [art]="l.listing.art" [color]="colors[l.listing.color]" /></a><div style="flex:1"><strong>{{ l.listing.title }}</strong><br /><span class="small muted">{{ l.listing.detail }}</span><br /><strong class="num">{{ market.money(l.listing.priceMinor * l.quantity) }}</strong></div>
          <div class="qty"><button type="button" class="round" [attr.aria-label]="l.quantity === 1 ? t('cart.remove', { name: l.listing.title }) : t('cart.less', { name: l.listing.title })" (click)="cart.set(l.listing, l.quantity - 1)"><gm-icon [name]="l.quantity === 1 ? 'close' : 'minus'" /></button><strong>{{ l.quantity }}</strong><button type="button" class="round" [disabled]="l.quantity >= l.listing.stock" [attr.aria-label]="t('cart.more', { name: l.listing.title })" (click)="cart.set(l.listing, l.quantity + 1)"><gm-icon name="plus" /></button></div></div> }</div>
        <fieldset class="choice"><legend class="sr-only">{{ t('cart.receive', { name: g.shop.name }) }}</legend>
          <label><input type="radio" [name]="'zone-' + g.shop.id" [checked]="!g.zone" (change)="cart.chooseZone(g.shop.id, null)" /><span>{{ t('cart.pickup', { city: g.shop.city }) }}</span><strong class="num">{{ t('common.free') }}</strong></label>
          @for (z of g.shop.zones; track z.id) { <label><input type="radio" [name]="'zone-' + g.shop.id" [checked]="g.zone?.id === z.id" (change)="cart.chooseZone(g.shop.id, z.id)" /><span>{{ t('cart.delivery', { zone: z.name }) }}@if (z.delay) { <br /><span class="small muted">{{ z.delay }}</span> }</span><strong class="num">{{ z.feeMinor ? market.money(z.feeMinor) : t('common.free') }}</strong></label> }</fieldset></section> }</div>
        <gm-summary><a class="btn" routerLink="/commander">{{ t('cart.order') }}</a></gm-summary></div> }
      @else { <gm-empty-cart /> } }</div>`,
})
export class CartPage extends Page {
  protected readonly cart = inject(Cart);
  protected readonly load = new Load(() => this.cart.refresh());
}

@Component({
  selector: 'gm-checkout',
  imports: [RouterLink, EmptyCart, Field, Problem, Summary, Wait],
  changeDetection: OnPush,
  template: `<form class="wrap stack" (submit)="send($event)" style="--gap:26px;padding-block:20px 90px"><gm-wait [of]="load" />
    @if (load.data(); as me) { @if (cart.groups().length) { <h1>{{ t('checkout.title') }}</h1><div class="columns"><div class="stack" style="--gap:26px">
      @if (!session.me()) { <p>{{ t('checkout.guest') }} <a routerLink="/connexion" [queryParams]="{ suite: '/commander' }" class="strong">{{ t('nav.login') }}</a></p> }
      <div class="two"><gm-field name="customerName" [label]="t('field.yourName')" autocomplete="name" [required]="true" [value]="session.me()?.user?.fullName ?? ''" /><gm-field name="phone" type="tel" [label]="t('field.phone')" [required]="true" [value]="market.phone(session.me()?.user?.phone ?? '')" /></div>
      @if (delivers()) { <div class="two"><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="me.addresses[0]?.region ?? ''" /><gm-field name="address" [label]="t('field.address')" [hint]="t('field.addressHint')" [max]="300" [required]="true" [value]="me.addresses[0]?.text ?? ''" /></div> }
      <gm-field name="note" [label]="t('checkout.note')" [long]="true" [max]="1000" />
      <div class="stack"><h2 style="font-size:28px">{{ t('checkout.pay') }}</h2><fieldset class="choice"><legend class="sr-only">{{ t('checkout.method') }}</legend>@for (m of methods(); track m.code) { <label><input type="radio" name="paymentCode" [value]="m.code" [checked]="$first" /><span>{{ m.label }}</span></label> }</fieldset></div><gm-problem [text]="problem()" /></div>
      <gm-summary><button class="btn" [disabled]="busy()">{{ cart.groups().length > 1 ? t('checkout.sendAll') : t('checkout.send') }}</button></gm-summary></div> }
      @else { <gm-empty-cart /> } }</form>`,
})
export class CheckoutPage extends Page {
  protected readonly cart = inject(Cart);
  protected readonly session = inject(Session);
  private readonly orders = inject(Orders);
  protected readonly regions = asOptions(this.market.config.regions);
  protected readonly load = new Load(async () => {
    await this.cart.refresh();
    return this.session.me() ? await this.api.get<BuyerPage>('/market/me') : { addresses: [] as BuyerPage['addresses'] };
  });
  protected readonly delivers = computed(() => this.cart.groups().some((g) => g.zone));
  /** Moyens acceptés par toutes les fermes du panier. */
  protected readonly methods = computed(() => this.market.config.paymentMethods.filter((m) => this.cart.groups().every((g) => g.shop.paymentCodes.includes(m.code))));
  private attempt = { body: '', key: '' };

  protected async send(e: Event) {
    const f = this.fields(e);
    const body: CheckoutInput = {
      customerName: f['customerName'] ?? '', phone: f['phone'] ?? '', region: f['region'] ?? '', address: f['address'] ?? '', note: f['note'] ?? '', paymentCode: f['paymentCode'] ?? '',
      orders: this.cart.groups().map((g: CartGroup) => ({ shopId: g.shop.id, zoneId: g.zone?.id ?? null, expectedTotalMinor: g.total, lines: g.lines.map((l) => ({ listingId: l.listing.id, quantity: l.quantity })) })),
    };
    // Même envoi répété après une coupure : même clé, donc pas de commande en double (R-BT-4).
    const text = JSON.stringify(body);
    if (this.attempt.body !== text) this.attempt = { body: text, key: crypto.randomUUID() };
    const sent = await this.act(async () => {
      const placed = await this.api.post<MarketOrderView[]>('/market/orders', body, this.attempt.key);
      this.orders.remember(placed);
      this.cart.placed.set(placed);
      this.cart.clear();
      await this.router.navigateByUrl('/merci');
    }, true);
    if (!sent) await this.cart.refresh().catch(() => false);
  }
}

@Component({
  selector: 'gm-thanks',
  imports: [RouterLink, ArtImage, OrderBadge],
  changeDetection: OnPush,
  template: `<div [style.background]="colors.lemon" style="margin-top:-74px;padding:110px 0 70px"><div class="wrap stack" style="--gap:20px;align-items:flex-start"><gm-art name="truck" look="width:230px;height:190px" /><h1>{{ t('thanks.title') }}</h1><p style="font-size:19px;max-width:46ch">{{ orders().length > 1 ? t('thanks.many') : t('thanks.one', { name: orders()[0]?.shop?.name }) }}</p></div></div>
    <div class="wrap stack" style="padding-block:40px 90px"><div class="farms">@for (o of orders(); track o.id) { <a class="card stack" style="text-decoration:none" [routerLink]="['/commandes', o.code]"><div class="row between"><strong class="num" style="font-size:26px">{{ o.code }}</strong><gm-order-badge [status]="o.status" /></div><span>{{ o.shop.name }}<br />{{ content(o.lines) }}</span><strong class="num" style="font-size:22px">{{ market.money(o.totalMinor) }}</strong></a> }</div>
      <div class="row"><a class="btn" routerLink="/annonces">{{ t('thanks.more') }}</a>@if (!session.me()) { <a class="btn outline" routerLink="/inscription">{{ t('thanks.account') }}</a> }</div></div>`,
})
export class ThanksPage extends Page {
  protected readonly session = inject(Session);
  protected readonly orders = inject(Cart).placed;
  protected readonly content = orderContent;
  constructor() {
    super();
    if (!this.orders().length) void this.router.navigateByUrl('/suivi', { replaceUrl: true });
  }
}

@Component({
  selector: 'gm-track',
  imports: [ArtImage, Field, Problem],
  changeDetection: OnPush,
  template: `<div class="wrap" style="padding-block:20px 90px"><div class="detail" style="align-items:center"><form class="stack" (submit)="find($event)" style="--gap:22px;max-width:520px"><h1>{{ t('track.title') }}</h1><gm-field name="code" [label]="t('track.code')" [required]="true" [max]="20" [value]="code() ?? ''" /><gm-field name="phone" type="tel" [label]="t('track.phone')" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('track.find') }}</button></form><div class="showcase" [style.--c]="colors.sky"><gm-art name="truck" kind="photo" /></div></div></div>`,
})
export class TrackPage extends Page {
  readonly code = input<string>();
  private readonly orders = inject(Orders);
  protected find(e: Event) {
    const f = this.fields(e);
    void this.act(async () => {
      const order = await this.orders.find(f['code'] ?? '', f['phone'] ?? '');
      await this.router.navigate(['/commandes', order.code]);
    }, true);
  }
}

@Component({
  selector: 'gm-order',
  imports: [Field, Icon, OrderBadge, OrderLines, OrderSteps, Problem, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:26px;padding-block:20px 90px"><gm-wait [of]="load" />
    @if (load.data(); as o) { <div class="row between"><h1>{{ o.code }}</h1><gm-order-badge [status]="o.status" /></div><div class="columns"><div class="card white"><gm-order-steps [order]="o" /></div><div class="stack"><section class="card"><h2 style="font-size:26px">{{ o.shop.name }}</h2><gm-order-lines [order]="o" /></section>
      <div class="row"><a class="btn" [href]="'tel:' + o.shop.phone"><gm-icon name="phone" />{{ t('order.call') }}</a>@if (o.status === 'PLACED') { @if (asking()) { <button type="button" class="btn outline" [disabled]="busy()" (click)="cancel(o.code)">{{ t('order.cancelYes') }}</button><button type="button" class="btn soft" (click)="asking.set(false)">{{ t('order.keep') }}</button> } @else { <button type="button" class="btn outline" (click)="asking.set(true)">{{ t('common.cancel') }}</button> } }</div>
      @if (o.status === 'DELIVERED' && !o.reviewed) { <form class="card stack" (submit)="review($event, o.code)"><h2 style="font-size:28px">{{ t('review.title') }}</h2><div class="row" role="group" [attr.aria-label]="t('review.group')">@for (n of [1, 2, 3, 4, 5]; track n) { <button type="button" class="round" style="width:52px;height:52px" [style.background]="n <= rating() ? colors.sun : '#fff'" [attr.aria-pressed]="n === rating()" [attr.aria-label]="t('review.value', { n })" (click)="rating.set(n)"><gm-icon name="star" [size]="26" /></button> }</div>
        <gm-field name="body" [label]="t('review.body')" [long]="true" [max]="1000" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy() || !rating()">{{ t('review.send') }}</button></form> }
      @if (o.reviewed) { <p class="muted">{{ t('review.done') }}</p> }</div></div> }</div>`,
})
export class OrderPage extends Page {
  readonly code = input.required<string>();
  private readonly orders = inject(Orders);
  protected readonly asking = signal(false);
  protected readonly rating = signal(0);
  protected readonly load = new Load<MarketOrderView>(async () => {
    await Promise.resolve(); // l'adresse n'est lue qu'une fois la page créée
    const phone = this.orders.phoneOf(this.code());
    if (phone) return this.orders.find(this.code(), phone);
    await this.router.navigate(['/suivi'], { queryParams: { code: this.code() }, replaceUrl: true });
    return new Promise<never>(() => undefined);
  });

  private access(code: string) {
    return { code, phone: this.orders.phoneOf(code) ?? '' };
  }
  protected cancel(code: string) {
    void this.act(async () => {
      this.load.data.set(await this.api.post<MarketOrderView>('/market/orders/cancel', this.access(code)));
      this.asking.set(false);
    });
  }
  protected review(e: Event, code: string) {
    const { body } = this.fields(e);
    void this.act(async () => {
      await this.api.post('/market/orders/review', { ...this.access(code), rating: this.rating(), body: body ?? '' });
      await this.load.run();
    }, true);
  }
}

