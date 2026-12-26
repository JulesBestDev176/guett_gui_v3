import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ListingPage, ListingPublic, ListingSort, ShopCard } from '@guettgui/contracts';
import { photoUrl } from '../core/api';
import { Cart } from '../core/cart';
import { PageTitles } from '../core/i18n';
import { initials, whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { Favorites } from '../core/session';
import { asOptions, Field } from '../ui/form';
import { Icon } from '../ui/icon';
import { Empty, Pager, Photo, ReviewCard, ShopTile, Stars, stockText, Tile, Verified, Wait } from '../ui/parts';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Les filtres vivent dans l'adresse : une recherche se partage et le retour arrière la retrouve. */
@Component({
  selector: 'gm-listings',
  imports: [RouterLink, Empty, Field, Pager, Tile, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:22px;padding-block:20px 90px"><div><nav class="crumbs" [attr.aria-label]="t('common.crumbs')"><a routerLink="/">{{ t('nav.home') }}</a><a routerLink="/annonces">{{ t('nav.listings') }}</a></nav><h1>{{ category()?.label ?? t('listings.title') }}</h1></div>
    <nav class="scroller" [attr.aria-label]="t('listings.categories')"><a class="chip" routerLink="/annonces" [queryParams]="{ rayon: null, p: null }" queryParamsHandling="merge" [attr.aria-current]="rayon() ? null : 'true'">{{ t('common.all') }}</a>@for (c of market.config.categories; track c.code) { <a class="chip" routerLink="/annonces" [queryParams]="{ rayon: c.code, p: null }" queryParamsHandling="merge" [attr.aria-current]="c.code === rayon() ? 'true' : null">{{ c.label }}</a> }</nav>
    <form class="filters" (submit)="apply($event)" (change)="apply($event)"><gm-field name="q" type="search" [label]="t('listings.word')" [hint]="t('listings.wordHint')" [value]="q() ?? ''" /><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="region() ?? ''" /><gm-field name="max" type="money" [label]="t('listings.max', { currency: market.config.currency.displaySymbol })" [value]="max() ?? ''" /><gm-field name="tri" [label]="t('listings.sort')" [options]="sorts" [value]="tri() ?? 'popular'" /><button class="sr-only">{{ t('common.search') }}</button></form>
    <div class="row between"><p class="strong" aria-live="polite">@if (page.data(); as p) { {{ p.total === 1 ? t('shop.listing') : t('shop.listings', { count: p.total }) }} }</p><button type="button" class="chip" [attr.aria-pressed]="dispo() === '1'" (click)="go({ dispo: dispo() === '1' ? null : '1' })">{{ t('listings.available') }}</button></div>
    <gm-wait [of]="page" />
    @if (page.data(); as p) { @if (p.items.length) { <div class="grid">@for (l of p.items; track l.id) { <gm-tile [item]="l" /> }</div><gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }
      @else { <gm-empty [art]="category()?.art ?? 'hen'" [title]="t('listings.none')" [text]="t('listings.noneText')"><a class="btn" routerLink="/annonces">{{ t('listings.clear') }}</a></gm-empty> } }</div>`,
})
export class ListingsPage extends Page {
  readonly q = input<string>();
  readonly rayon = input<string>();
  readonly region = input<string>();
  readonly max = input<string>();
  readonly tri = input<string>();
  readonly dispo = input<string>();
  readonly p = input<string>();
  protected readonly category = computed(() => this.market.category(this.rayon() ?? ''));
  protected readonly regions = [{ value: '', label: this.t('common.allRegions') }, ...asOptions(this.market.config.regions)];
  protected readonly sorts: Array<{ value: ListingSort; label: string }> = [
    { value: 'popular', label: this.t('sort.popular') }, { value: 'recent', label: this.t('sort.recent') }, { value: 'price-asc', label: this.t('sort.priceAsc') }, { value: 'price-desc', label: this.t('sort.priceDesc') },
  ];
  protected readonly page = new Load(() => {
    const max = this.market.toMinor(this.max() ?? '');
    return this.api.get<ListingPage>('/market/listings', { q: this.q(), category: this.rayon(), region: this.region(), max: Number.isNaN(max) ? null : max, inStock: this.dispo() === '1', sort: this.tri(), page: this.p() });
  }, false);

  constructor() {
    super();
    effect(() => {
      void [this.q(), this.rayon(), this.region(), this.max(), this.tri(), this.dispo(), this.p()];
      void this.page.run();
    });
  }

  protected apply(e: Event) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<string, string>;
    this.go({ q: f['q']?.trim() || null, region: f['region'] || null, max: f['max']?.replace(/[^\d.,]/g, '') || null, tri: f['tri'] === 'popular' ? null : f['tri'] });
  }
  protected go(changes: Record<string, unknown>) {
    void this.router.navigate(['/annonces'], { queryParams: { p: null, ...changes }, queryParamsHandling: 'merge' });
  }
  protected readonly turn = (p: number) => { this.go({ p: p > 1 ? p : null }); scrollTo({ top: 0 }); };
}

@Component({
  selector: 'gm-listing',
  imports: [RouterLink, Icon, Photo, ReviewCard, Stars, Tile, Verified, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:14px;padding-block:14px 90px"><nav class="crumbs" [attr.aria-label]="t('common.crumbs')"><a routerLink="/">{{ t('nav.home') }}</a><a routerLink="/annonces">{{ t('nav.listings') }}</a>@if (category(); as c) { <a routerLink="/annonces" [queryParams]="{ rayon: c.code }">{{ c.label }}</a> }</nav>
    <gm-wait [of]="load" />
    @if (load.data(); as l) { <div class="detail"><div><div class="showcase" [style.--c]="colors[l.color]"><gm-photo [photo]="l.photos[shown()]" [art]="l.art" [alt]="l.title" [eager]="true" /></div>
        @if (l.photos.length > 1) { <div class="thumbs" [style.--c]="colors[l.color]">@for (ph of l.photos; track ph) { <button type="button" [attr.aria-pressed]="$index === shown()" [attr.aria-label]="t('listing.photo', { n: $index + 1 })" (click)="shown.set($index)"><img [src]="photo(ph)" alt="" /></button> }</div> }</div>
      <div class="stack" style="--gap:22px"><div class="stack" style="--gap:10px"><h1>{{ l.title }}</h1><div class="row" style="--gap:16px"><span class="strong">{{ l.detail }}</span>@if (rating(); as r) { <gm-stars [value]="r" /> }<span class="muted">{{ stock(l.stock) }}</span></div></div>
        @if (l.about) { <p style="font-size:18px;max-width:52ch;white-space:pre-line">{{ l.about }}</p> }
        <strong class="num" style="font-size:clamp(38px,4vw,54px)">{{ market.money(l.priceMinor * quantity()) }}</strong>
        <div class="row">@if (l.stock) { <div class="qty"><button type="button" class="round" [disabled]="quantity() <= 1" [attr.aria-label]="t('qty.less')" (click)="quantity.set(quantity() - 1)"><gm-icon name="minus" /></button><strong aria-live="polite">{{ quantity() }}</strong><button type="button" class="round" [disabled]="quantity() >= l.stock" [attr.aria-label]="t('qty.more')" (click)="quantity.set(quantity() + 1)"><gm-icon name="plus" /></button></div> }
          <button type="button" class="round" style="width:54px;height:54px" [class.on]="favorites.has(l.id)" [attr.aria-pressed]="favorites.has(l.id)" [attr.aria-label]="t('listing.like')" (click)="favorites.toggle(l.id)"><gm-icon name="heart" [size]="24" /></button>
          <button type="button" class="btn" style="flex:1 1 220px" [disabled]="!l.stock" (click)="add(l)"><gm-icon name="cart" />{{ l.stock ? t('listing.add') : t('stock.none') }}</button></div>
        <div class="card stack" style="--gap:14px"><div class="row between"><div class="row"><span class="avatar" [style.--c]="colors[l.seller.color]">{{ letters(l.seller.ownerName) }}</span><div><strong>{{ l.seller.name }}</strong><br /><span class="small muted">{{ l.seller.ownerName }}, {{ l.seller.city }}</span></div></div>@if (l.seller.verified) { <gm-verified /> }</div>
          <div class="row"><a class="btn mini" [routerLink]="['/eleveurs', l.seller.slug]">{{ t('listing.farm') }}</a><a class="btn mini light" [href]="'tel:' + l.seller.phone"><gm-icon name="phone" />{{ t('common.call') }}</a><a class="btn mini light" [href]="wa(l.seller.phone)" target="_blank" rel="noopener"><gm-icon name="message" />WhatsApp</a></div></div>
        <div><div class="line"><span>{{ t('listing.pickup', { city: l.seller.city }) }}</span><strong class="num">{{ t('common.free') }}</strong></div>@for (z of l.seller.zones; track z.id) { <div class="line"><span>{{ z.name }}<br /><span class="small muted">{{ z.delay }}</span></span><strong class="num">{{ z.feeMinor ? market.money(z.feeMinor) : t('common.free') }}</strong></div> }</div></div></div>
      @if (l.lastReviews.length) { <section class="stack" style="--gap:20px;padding-top:50px"><h2>{{ t('listing.reviews') }}</h2><div class="farms">@for (r of l.lastReviews; track r.id) { <gm-review [review]="r" /> }</div></section> }
      @if (l.similar.length) { <section class="stack" style="--gap:24px;padding-top:50px"><h2>{{ t('listing.similar') }}</h2><div class="grid">@for (s of l.similar; track s.id) { <gm-tile [item]="s" /> }</div></section> } }</div>`,
})
export class ListingPageView extends Page {
  readonly id = input.required<string>();
  protected readonly favorites = inject(Favorites);
  private readonly cart = inject(Cart);
  private readonly titles = inject(PageTitles);
  protected readonly shown = signal(0);
  protected readonly quantity = signal(1);
  protected readonly load = new Load(() => this.api.get<ListingPublic>(`/market/listings/${this.id()}`), false);
  protected readonly category = computed(() => this.market.category(this.load.data()?.categoryCode ?? ''));
  /** Note de cette annonce, seulement si quelqu'un l'a notée. */
  protected readonly rating = computed(() => {
    const r = this.load.data()?.lastReviews ?? [];
    return r.length ? r.reduce((t, x) => t + x.rating, 0) / r.length : null;
  });
  protected readonly photo = photoUrl;
  protected readonly letters = initials;
  protected readonly wa = whatsapp;
  protected readonly stock = (n: number) => stockText(this.t, n);

  constructor() {
    super();
    effect(() => {
      this.id();
      this.load.data.set(undefined);
      this.shown.set(0);
      this.quantity.set(1);
      void this.load.run().then(() => { const l = this.load.data(); if (l) this.titles.set(l.title); });
    });
  }

  protected add(l: ListingPublic) {
    const added = this.cart.add(l, this.quantity());
    this.toast.show(added ? this.t('cart.added', { name: l.title }) : this.t('cart.max', { count: l.stock }), { path: '/panier', label: this.t('cart.see') });
  }
}

@Component({
  selector: 'gm-shops',
  imports: [RouterLink, Empty, Field, Icon, ShopTile, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:22px;padding-block:20px 90px"><div><nav class="crumbs" [attr.aria-label]="t('common.crumbs')"><a routerLink="/">{{ t('nav.home') }}</a></nav><h1>{{ t('shops.title') }}</h1></div>
    <form class="filters" style="max-width:760px" (submit)="apply($event)" (change)="apply($event)"><gm-field name="q" type="search" [label]="t('shops.word')" [value]="q() ?? ''" /><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="region() ?? ''" /><button class="sr-only">{{ t('common.search') }}</button></form>
    <div class="row between"><p class="strong" aria-live="polite">@if (list.data(); as l) { {{ l.length === 1 ? t('shops.one') : t('shops.many', { count: l.length }) }} }</p><button type="button" class="chip" [attr.aria-pressed]="verifie() === '1'" (click)="go({ verifie: verifie() === '1' ? null : '1' })"><gm-icon name="shield" [size]="18" />{{ t('shops.verified') }}</button></div>
    <gm-wait [of]="list" />@if (list.data(); as l) { @if (l.length) { <div class="farms">@for (s of l; track s.id) { <gm-shop-card [shop]="s" /> }</div> } @else { <gm-empty art="sheep" [title]="t('shops.none')" [text]="t('shops.noneText')" /> } }</div>`,
})
export class ShopsPage extends Page {
  readonly q = input<string>();
  readonly region = input<string>();
  readonly verifie = input<string>();
  protected readonly regions = [{ value: '', label: this.t('common.allRegions') }, ...asOptions(this.market.config.regions)];
  protected readonly list = new Load(() => this.api.get<ShopCard[]>('/market/shops', { q: this.q(), region: this.region(), verified: this.verifie() === '1' }), false);

  constructor() {
    super();
    effect(() => {
      void [this.q(), this.region(), this.verifie()];
      void this.list.run();
    });
  }
  protected apply(e: Event) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<string, string>;
    this.go({ q: f['q']?.trim() || null, region: f['region'] || null });
  }
  protected go(queryParams: Record<string, unknown>) {
    void this.router.navigate(['/eleveurs'], { queryParams, queryParamsHandling: 'merge' });
  }
}
