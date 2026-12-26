import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { LISTING_PHOTOS_MAX, ListingInput, ListingSuggestion, MarketColor, SellerListing, SellerShop } from '@guettgui/contracts';
import { photoUrl } from '../core/api';
import { Load, Page } from '../core/page';
import { shrinkPhoto } from '../core/photos';
import { Field, Problem, Swatches } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Empty, Photo, stockText, Wait } from '../ui/parts';
import { AuditMeta, Head } from '../ui/space';
import { Draft } from './draft';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };

@Component({
  selector: 'gm-seller-listings',
  imports: [RouterLink, ArtImage, AuditMeta, Empty, Head, Icon, Photo, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('sellerListings.title')"><a class="btn" routerLink="/vendeur/annonces/nouvelle"><gm-icon name="plus" />{{ t('common.add') }}</a></gm-head><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="scroller">@for (f of filters; track f.label) { <button type="button" class="chip" [style.background]="filter() === $index ? null : '#fff'" [attr.aria-pressed]="filter() === $index" (click)="filter.set($index)">{{ f.label }} {{ all.filter(f.keep).length }}</button> }</div>
      @for (s of suggestions.data() ?? []; track $index) { <div class="card row between" [style.background]="colors.sky"><div class="row"><gm-art name="chick" look="width:64px;height:58px" /><div><strong>{{ t('suggestion.title') }}</strong><br /><span class="small">{{ s.stock }} × {{ s.title }}@if (s.detail) {, {{ s.detail }}}@if (s.priceMinor !== null) {, {{ market.money(s.priceMinor) }}}</span></div></div><button type="button" class="btn mini" (click)="use(s)">{{ t('suggestion.sell') }}</button></div> }
      @if (shown().length) { <div class="products">@for (l of shown(); track l.id) { <article class="product"><div class="canvas" [style.--c]="colors[l.color]"><gm-photo [photo]="l.photos[0]" [art]="l.art" /><span class="badge">{{ state(l) }}</span></div><div class="body"><div><h3>{{ l.title }}</h3><span class="small muted">{{ l.detail }}@if (l.detail) {, }{{ l.views === 1 ? t('sellerListings.viewed') : t('sellerListings.views', { count: l.views }) }}</span></div><strong class="num" style="font-size:21px">{{ market.money(l.priceMinor) }}</strong>
        <div class="row between"><div class="qty"><button type="button" class="round" [disabled]="busy() || !l.stock" [attr.aria-label]="t('stock.less', { name: l.title })" (click)="stock(l, -1)"><gm-icon name="minus" /></button><strong aria-live="polite">{{ l.stock }}</strong><button type="button" class="round" [disabled]="busy()" [attr.aria-label]="t('stock.more', { name: l.title })" (click)="stock(l, 1)"><gm-icon name="plus" /></button></div><a class="round dark" [routerLink]="['/vendeur/annonces', l.id]" [attr.aria-label]="t('sellerListings.edit', { name: l.title })"><gm-icon name="edit" /></a></div><gm-audit-meta [meta]="l.meta" /></div></article> }</div> }
      @else { <gm-empty art="hen" [title]="t('sellerListings.none')" [text]="t('sellerListings.noneText')"><a class="btn" routerLink="/vendeur/annonces/nouvelle">{{ t('sellerListings.add') }}</a></gm-empty> } }`,
})
export class SellerListings extends Page {
  private readonly draft = inject(Draft);
  protected readonly load = new Load(() => this.api.get<SellerListing[]>('/market/shop/listings'));
  protected readonly suggestions = new Load(() => this.api.get<ListingSuggestion[]>('/market/shop/suggestions'));
  protected readonly filter = signal(0);
  protected readonly filters: Array<{ label: string; keep: (l: SellerListing) => boolean }> = [
    { label: this.t('filter.all'), keep: () => true }, { label: this.t('filter.online'), keep: (l) => l.status === 'ACTIVE' && l.stock > 0 },
    { label: this.t('filter.empty'), keep: (l) => !l.stock }, { label: this.t('filter.hidden'), keep: (l) => l.status !== 'ACTIVE' },
  ];
  protected readonly shown = computed(() => (this.load.data() ?? []).filter(this.filters[this.filter()]!.keep));

  protected state(l: SellerListing) {
    return l.status === 'BLOCKED' ? this.t('listingStatus.BLOCKED') : l.status === 'HIDDEN' ? this.t('listingStatus.HIDDEN') : stockText(this.t, l.stock);
  }
  protected stock(l: SellerListing, delta: number) {
    void this.act(async () => {
      const next = await this.api.post<SellerListing>(`/market/shop/listings/${l.id}/stock`, { delta });
      this.load.data.update((all) => all?.map((x) => (x.id === l.id ? next : x)));
    });
  }
  protected use(s: ListingSuggestion) {
    this.draft.value = s;
    void this.router.navigateByUrl('/vendeur/annonces/nouvelle');
  }
}

@Component({
  selector: 'gm-listing-editor',
  imports: [RouterLink, AuditMeta, Field, Icon, Photo, Problem, Swatches, Wait],
  changeDetection: OnPush,
  host,
  template: `<a class="link" style="align-self:flex-start" routerLink="/vendeur/annonces"><gm-icon name="back" />{{ t('space.listings') }}</a><h1>{{ id() ? t('editor.edit') : t('editor.new') }}</h1><gm-wait [of]="load" />
    @if (load.data(); as d) { <div class="split"><form class="card stack" style="--gap:22px" (submit)="save($event)" (input)="preview($event)"><div class="scroller" role="group" [attr.aria-label]="t('editor.category')">@for (c of market.config.categories; track c.code) { <button type="button" class="chip" [attr.aria-pressed]="c.code === category().code" (click)="category.set(c)">{{ c.label }}</button> }</div>
      <div class="stack" style="--gap:10px"><div class="row between"><h2>{{ t('editor.photos') }}</h2><span class="muted">{{ photos().length ? t('editor.photoCount', { count: photos().length, max }) : t('editor.noPhoto') }}</span></div><div class="drop" [style.--c]="colors[color()]">@for (p of photos(); track p) { <div><img [src]="url(p)" [alt]="t('listing.photo', { n: $index + 1 })" />@if ($first) { <em>{{ t('editor.main') }}</em> } @else { <button type="button" class="btn mini light" style="position:absolute;left:6px;bottom:6px;min-height:34px;padding:0 10px;font-size:13px" (click)="first(p)">{{ t('editor.first') }}</button> }<button type="button" class="round" [attr.aria-label]="t('editor.removePhoto', { n: $index + 1 })" (click)="drop(p)"><gm-icon name="close" [size]="16" /></button></div> }
        @if (photos().length < max) { <label><gm-icon name="photo" [size]="26" />{{ sending() ? t('editor.sending') : t('common.add') }}<input type="file" accept="image/*" multiple [disabled]="sending()" [attr.aria-label]="t('editor.addPhotos')" (change)="upload($event)" /></label> }</div></div>
      <div class="two"><gm-field name="title" [label]="t('editor.name')" [required]="true" [value]="d.title" /><gm-field name="detail" [label]="t('editor.detail')" [value]="d.detail" /></div><div class="two"><gm-field name="price" type="money" [label]="t('editor.price', { currency: market.config.currency.displaySymbol })" [required]="true" [value]="d.price" /><gm-field name="stock" [label]="t('editor.stock')" [numeric]="true" [required]="true" [value]="d.stock" /></div><gm-field name="about" [label]="t('editor.about')" [long]="true" [max]="1000" [value]="d.about" />
      <fieldset><legend class="strong small" style="margin-bottom:10px">{{ t('editor.color') }}</legend><gm-swatches [value]="color()" [pick]="setColor" /></fieldset><gm-problem [text]="problem()" />
      <div class="row"><button class="btn" style="flex:1" [disabled]="busy() || sending()">{{ id() ? t('common.save') : t('suggestion.sell') }}</button>@if (d.saved; as s) { @if (s.status !== 'BLOCKED') { <button type="button" class="btn outline" [disabled]="busy()" (click)="status(s.status === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE')">{{ s.status === 'ACTIVE' ? t('editor.hide') : t('editor.show') }}</button> }<button type="button" class="btn soft" [disabled]="busy()" (click)="archive()">{{ archiving() ? t('editor.archiveYes') : t('editor.archive') }}</button> }</div>@if (d.saved; as s) { <gm-audit-meta [meta]="s.meta" /> }</form>
      <aside class="sticky stack" [attr.aria-label]="t('editor.preview')"><h2>{{ t('editor.inShop') }}</h2><div class="tile" [style.--c]="colors[color()]" style="height:420px"><gm-photo [photo]="photos()[0]" [art]="category().art" /><div class="head" style="right:18px"><h3 style="font-size:32px;overflow-wrap:anywhere">{{ live().title || t('editor.yours') }}</h3><span>{{ live().detail }}<br />{{ d.shop.name }}</span></div><div class="foot" style="min-height:58px"><strong class="num" style="font-size:20px">{{ live().price }}</strong></div></div></aside></div> }`,
})
export class ListingEditor extends Page {
  /** Absent : nouvelle annonce. */
  readonly id = input<string>();
  private readonly draft = inject(Draft);
  protected readonly max: typeof LISTING_PHOTOS_MAX = 5;
  protected readonly category = signal(this.market.config.categories[0]!);
  protected readonly color = signal<MarketColor>('lemon');
  protected readonly photos = signal<string[]>([]);
  protected readonly sending = signal(false);
  protected readonly archiving = signal(false);
  protected readonly live = signal({ title: '', detail: '', price: '' });
  protected readonly url = photoUrl;
  protected readonly setColor = (c: MarketColor) => this.color.set(c);

  protected readonly load = new Load(async () => {
    const [shop, all] = await Promise.all([this.api.get<SellerShop>('/market/shop'), this.id() ? this.api.get<SellerListing[]>('/market/shop/listings') : []]);
    const saved = all.find((l) => l.id === this.id()) ?? null;
    if (this.id() && !saved) await this.router.navigateByUrl('/vendeur/annonces', { replaceUrl: true });
    const s = saved ? null : this.draft.take();
    if (saved) {
      this.category.set(this.market.category(saved.categoryCode) ?? this.category());
      this.photos.set(saved.photos);
    }
    this.color.set(saved?.color ?? shop.color);
    const price = saved?.priceMinor ?? s?.priceMinor ?? null;
    const start = { title: saved?.title ?? s?.title ?? '', detail: saved?.detail ?? s?.detail ?? '' };
    this.live.set({ ...start, price: price === null ? '' : this.market.money(price) });
    return { ...start, shop, saved, about: saved?.about ?? '', stock: String(saved?.stock ?? s?.stock ?? 1), price: price === null ? '' : this.market.toMajor(price) };
  }, false);

  constructor() {
    super();
    effect(() => {
      this.id();
      untracked(() => void this.load.run());
    });
  }

  protected preview(e: Event) {
    const f = new FormData(e.currentTarget as HTMLFormElement);
    const minor = this.market.toMinor(String(f.get('price') ?? ''));
    this.live.set({ title: String(f.get('title') ?? ''), detail: String(f.get('detail') ?? ''), price: Number.isNaN(minor) ? '' : this.market.money(minor) });
  }
  protected first(id: string) {
    this.photos.update((l) => [id, ...l.filter((p) => p !== id)]);
  }
  protected drop(id: string) {
    this.photos.update((l) => l.filter((p) => p !== id));
  }
  protected async upload(e: Event) {
    const box = e.target as HTMLInputElement;
    const files = [...(box.files ?? [])].slice(0, this.max - this.photos().length);
    this.sending.set(true);
    for (const file of files) {
      const photo = await shrinkPhoto(file);
      if (!photo) {
        this.toast.show(this.t('editor.badPhoto'));
        continue;
      }
      try {
        const { id } = await this.api.post<{ id: string }>('/market/shop/photos', photo);
        this.photos.update((l) => [...l, id]);
      } catch (error) {
        this.toast.show(this.explain(error));
      }
    }
    box.value = '';
    this.sending.set(false);
  }

  protected save(e: Event) {
    const f = this.fields(e);
    const priceMinor = this.market.toMinor(f['price'] ?? '');
    const stock = Number((f['stock'] ?? '').replace(/\s/g, ''));
    if (Number.isNaN(priceMinor) || !Number.isInteger(stock) || stock < 0) {
      this.problem.set(this.t('editor.numbers'));
      return;
    }
    const c = this.category();
    const body: ListingInput = { title: f['title'] ?? '', detail: f['detail'] ?? '', about: f['about'] ?? '', categoryCode: c.code, priceMinor, stock, color: this.color(), art: c.art, photos: this.photos() };
    const saved = this.load.data()?.saved;
    void this.act(async () => {
      if (saved) await this.api.patch(`/market/shop/listings/${saved.id}`, body, saved.meta.version);
      else await this.api.post('/market/shop/listings', body);
      this.toast.show(saved ? this.t('common.saved') : this.t('editor.online'));
      await this.router.navigateByUrl('/vendeur/annonces');
    }, true);
  }
  protected status(status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED') {
    void this.act(async () => {
      await this.api.post(`/market/shop/listings/${this.id()}/status`, { status });
      await this.router.navigateByUrl('/vendeur/annonces');
    }, true);
  }
  protected archive() {
    if (this.archiving()) this.status('ARCHIVED');
    else this.archiving.set(true);
  }
}
