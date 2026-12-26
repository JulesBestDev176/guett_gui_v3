import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ListingCard, MarketArt, MarketOrderLine, MarketOrderView, ShopCard, ShopReview } from '@guettgui/contracts';
import { photoUrl } from '../core/api';
import { Cart } from '../core/cart';
import { type Load, Page } from '../core/page';
import { Favorites } from '../core/session';
import { ArtImage, Icon, ICONS } from './icon';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Photo de l'éleveur, ou dessin du rayon en attendant. */
@Component({
  selector: 'gm-photo',
  imports: [ArtImage],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `@if (photo(); as id) { <img [class]="kind() + ' cover'" [src]="url(id)" [alt]="alt()" [attr.loading]="eager() ? null : 'lazy'" decoding="async" /> } @else { <gm-art [name]="art()" [kind]="kind()" /> }`,
})
export class Photo {
  readonly photo = input.required<string | null | undefined>();
  readonly art = input.required<MarketArt>();
  readonly kind = input('photo');
  readonly alt = input('');
  readonly eager = input(false);
  protected readonly url = photoUrl;
}

@Component({
  selector: 'gm-thumb',
  imports: [Photo],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="thumb" [style.--c]="color()"><gm-photo [photo]="photo()" [art]="art()" kind="" /></span>`,
})
export class Thumb {
  readonly photo = input.required<string | null | undefined>();
  readonly art = input.required<MarketArt>();
  readonly color = input.required<string>();
}

@Component({
  selector: 'gm-stars',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="star"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="#f5a81c"><path [attr.d]="star" /></svg><span class="sr-only">{{ t('common.rating') }} </span>{{ market.decimal(value()) }}</span>`,
})
export class Stars extends Page {
  readonly value = input.required<number>();
  protected readonly star = ICONS.star;
}

@Component({
  selector: 'gm-verified',
  imports: [Icon],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="verified"><gm-icon name="shield" [size]="18" />{{ t('common.verified') }}</span>`,
})
export class Verified extends Page {}

@Component({
  selector: 'gm-empty',
  imports: [ArtImage],
  changeDetection: OnPush,
  template: `<div class="empty"><gm-art [name]="art()" />@if (main()) { <h1 style="font-size:32px">{{ title() }}</h1> } @else { <h2 style="font-size:32px">{{ title() }}</h2> }@if (text()) { <p class="muted">{{ text() }}</p> }<ng-content /></div>`,
})
export class Empty {
  readonly art = input.required<string>();
  readonly title = input.required<string>();
  readonly text = input('');
  /** Titre principal de la page. */
  readonly main = input(false);
}

/** Attente ou erreur d'un chargement ; ne montre rien une fois la donnée reçue. */
@Component({
  selector: 'gm-wait',
  imports: [Empty],
  changeDetection: OnPush,
  template: `@if (of().data() === undefined) {
    @if (of().error(); as e) { <gm-empty art="goat" [title]="t('errors.title')" [text]="explain(e)"><button type="button" class="btn" (click)="of().run()">{{ t('common.retry') }}</button></gm-empty> }
    @else { <p class="loading" role="status">{{ t('common.loading') }}</p> }
  }`,
})
export class Wait extends Page {
  readonly of = input.required<Load<unknown>>();
}

@Component({
  selector: 'gm-tile',
  imports: [RouterLink, Icon, Photo],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<article class="tile" [style.--c]="colors[item().color]">
    <gm-photo [photo]="item().photos[0]" [art]="item().art" />
    <div class="head"><h3>{{ item().title }}</h3><span>{{ item().detail }}<br />{{ item().shop.name }}</span></div>
    <a class="overlay" [routerLink]="['/annonces', item().id]" [attr.aria-label]="item().title + ', ' + item().detail + ', ' + item().shop.name"></a>
    <button type="button" class="round heart" [class.on]="liked()" [attr.aria-pressed]="liked()" [attr.aria-label]="t('tile.like', { name: item().title })" (click)="favorites.toggle(item().id)"><gm-icon name="heart" /></button>
    <div class="foot"><div><strong class="num">{{ market.money(item().priceMinor) }}</strong><span>{{ stock() }}</span></div>
      @if (item().stock) { <button type="button" class="round dark" [attr.aria-label]="t('tile.add', { name: item().title })" (click)="add()"><gm-icon name="plus" [size]="22" /></button> }</div>
  </article>`,
})
export class Tile extends Page {
  readonly item = input.required<ListingCard>();
  protected readonly favorites = inject(Favorites);
  private readonly cart = inject(Cart);
  protected readonly liked = computed(() => this.favorites.has(this.item().id));
  protected readonly stock = computed(() => stockText(this.t, this.item().stock));

  protected add() {
    const added = this.cart.add(this.item());
    this.toast.show(added ? this.t('cart.added', { name: this.item().title }) : this.t('cart.max', { count: this.item().stock }), { path: '/panier', label: this.t('cart.see') });
  }
}

export function stockText(t: Page['t'], n: number) {
  return n === 0 ? t('stock.none') : n === 1 ? t('stock.one') : t('stock.many', { count: n });
}

@Component({
  selector: 'gm-shop-card',
  imports: [RouterLink, ArtImage, Icon, Stars, Verified],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<a class="farm" [routerLink]="['/eleveurs', shop().slug]" [style.--c]="colors[shop().color]"><div class="canvas"><gm-art [name]="shop().art" /></div>
    <div class="body"><div class="row between"><h3>{{ shop().name }}</h3>@if (shop().rating; as r) { <gm-stars [value]="r" /> }</div>
      <span class="muted">{{ shop().city }}, {{ shop().listings === 1 ? t('shop.listing') : t('shop.listings', { count: shop().listings }) }}</span>
      <div class="row between" style="margin-top:auto">@if (shop().verified) { <gm-verified /> } @else { <span class="small muted">{{ t('common.unverified') }}</span> }<gm-icon name="arrow" /></div></div></a>`,
})
export class ShopTile extends Page {
  readonly shop = input.required<ShopCard>();
}

@Component({
  selector: 'gm-review',
  imports: [Stars],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<article class="card stack" [class.tint]="tint() !== null" [attr.data-i]="tint()" style="--gap:10px"><div class="row between"><strong>{{ review().authorName }}</strong><gm-stars [value]="review().rating" /></div>@if (review().body) { <p>{{ review().body }}</p> }<span class="small">{{ market.date(review().createdAt) }}@if (review().about) {, {{ review().about }}}</span></article>`,
})
export class ReviewCard extends Page {
  readonly review = input.required<ShopReview>();
  readonly tint = input<number | null>(null);
}

export const ORDER_COLORS: Record<MarketOrderView['status'], string> = { PLACED: '#ffd95c', CONFIRMED: '#b7dcff', READY: '#a8ebc4', SHIPPED: '#ff9d7d', DELIVERED: '#dfe6d8', CANCELLED: '#ffc9dc' };

@Component({
  selector: 'gm-order-badge',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="badge" [style.background]="color[status()]">{{ t('orderStatus.' + status()) }}</span>`,
})
export class OrderBadge extends Page {
  readonly status = input.required<MarketOrderView['status']>();
  protected readonly color = ORDER_COLORS;
}

export const orderContent = (lines: MarketOrderLine[]) => lines.map((l) => `${l.quantity} × ${l.title}`).join(', ');

/** Détail chiffré d'une commande, aux prix figés le jour de l'achat. */
@Component({
  selector: 'gm-order-lines',
  imports: [Thumb],
  changeDetection: OnPush,
  template: `@for (l of order().lines; track l.listingId) {
      <div class="line"><gm-thumb [photo]="l.photo" [art]="l.art" [color]="colors[l.color]" /><div style="flex:1"><strong>{{ l.title }}</strong><br /><span class="small muted">{{ l.detail }}@if (l.detail) {, }{{ l.quantity }} × {{ market.money(l.unitPriceMinor) }}</span></div><strong class="num">{{ market.money(l.unitPriceMinor * l.quantity) }}</strong></div>
    }
    <div class="line"><span>{{ order().zoneName ? t('order.delivery', { zone: order().zoneName }) : t('order.pickup') }}</span><strong class="num">{{ order().feeMinor ? market.money(order().feeMinor) : t('common.free') }}</strong></div>
    <div class="line"><strong>{{ t('order.total', { method: order().paymentLabel }) }}</strong><strong class="num" style="font-size:26px">{{ market.money(order().totalMinor) }}</strong></div>`,
})
export class OrderLines extends Page {
  readonly order = input.required<MarketOrderView>();
}

@Component({
  selector: 'gm-order-steps',
  imports: [Icon],
  changeDetection: OnPush,
  template: `@if (order().status === 'CANCELLED') { <p class="error">{{ t('order.cancelled') }} {{ order().cancelReason }}</p> }
    @else { <ol class="steps">@for (s of steps(); track s.status) { <li [class.done]="s.at"><i>@if (s.at) { <gm-icon name="check" [size]="18" /> }</i><span [class.strong]="s.now" style="padding-top:4px">{{ s.label }}@if (s.at) { <br /><span class="small muted">{{ s.at }}</span> }</span></li> }</ol> }`,
})
export class OrderSteps extends Page {
  readonly order = input.required<MarketOrderView>();
  protected readonly steps = computed(() => {
    const o = this.order();
    const pickup = !o.zoneName;
    const labels = {
      PLACED: this.t('steps.placed'), CONFIRMED: this.t('steps.confirmed'), READY: pickup ? this.t('steps.pickup') : this.t('steps.ready'),
      SHIPPED: this.t('steps.shipped'), DELIVERED: pickup ? this.t('steps.taken') : this.t('steps.delivered'),
    };
    return (Object.keys(labels) as Array<keyof typeof labels>).filter((s) => s !== 'SHIPPED' || !pickup).map((status) => {
      const at = o.events.find((e) => e.status === status)?.at;
      return { status, label: labels[status], at: at ? this.market.date(at) : '', now: o.status === status };
    });
  });
}

/** Pagination des listes longues. */
@Component({
  selector: 'gm-pager',
  imports: [Icon],
  changeDetection: OnPush,
  template: `@if (pages() > 1) { <nav class="row" style="justify-content:center;padding-top:24px" [attr.aria-label]="t('pager.label')">
      <button type="button" class="round" [disabled]="page() <= 1" [attr.aria-label]="t('pager.previous')" (click)="go()(page() - 1)"><gm-icon name="back" /></button><span class="strong">{{ t('pager.of', { page: page(), pages: pages() }) }}</span>
      <button type="button" class="round" [disabled]="page() >= pages()" [attr.aria-label]="t('pager.next')" (click)="go()(page() + 1)"><gm-icon name="next" /></button></nav> }`,
})
export class Pager extends Page {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly size = input.required<number>();
  readonly go = input.required<(page: number) => void>();
  protected readonly pages = computed(() => Math.ceil(this.total() / this.size()));
}
