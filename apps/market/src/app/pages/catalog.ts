import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdCard, AdContact, AdPage, AdPublic, AdReportInput, AdSort } from '@guettgui/contracts';
import { photoUrl } from '../core/api';
import { PageTitles } from '../core/i18n';
import { whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { asOptions, Field, Problem } from '../ui/form';
import { Icon } from '../ui/icon';
import { Empty, Pager, Photo, placeOf, Tile, Wait } from '../ui/parts';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Les filtres vivent dans l'adresse : une recherche se partage et le retour arrière la retrouve. */
@Component({
  selector: 'gm-listings',
  imports: [RouterLink, Empty, Field, Pager, Tile, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:22px;padding-block:20px 90px"><div><nav class="crumbs" [attr.aria-label]="t('common.crumbs')"><a routerLink="/">{{ t('nav.home') }}</a><a routerLink="/annonces">{{ t('nav.listings') }}</a></nav><h1>{{ category()?.label ?? t('listings.title') }}</h1></div>
    <nav class="scroller" [attr.aria-label]="t('listings.categories')"><a class="chip" routerLink="/annonces" [queryParams]="{ rayon: null, p: null }" queryParamsHandling="merge" [attr.aria-current]="rayon() ? null : 'true'">{{ t('common.all') }}</a>@for (c of market.config.categories; track c.code) { <a class="chip" routerLink="/annonces" [queryParams]="{ rayon: c.code, p: null }" queryParamsHandling="merge" [attr.aria-current]="c.code === rayon() ? 'true' : null">{{ c.label }}</a> }</nav>
    <form class="filters" (submit)="apply($event)" (change)="apply($event)"><gm-field name="q" type="search" [label]="t('listings.word')" [hint]="t('listings.wordHint')" [value]="q() ?? ''" /><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="region() ?? ''" /><gm-field name="max" type="money" [label]="t('listings.max', { currency: market.config.currency.displaySymbol })" [value]="max() ?? ''" /><gm-field name="tri" [label]="t('listings.sort')" [options]="sorts" [value]="tri() ?? 'recent'" /><button class="sr-only">{{ t('common.search') }}</button></form>
    <p class="strong" aria-live="polite">@if (page.data(); as p) { {{ p.total === 1 ? t('listings.one') : t('listings.many', { count: p.total }) }} }</p>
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
  readonly p = input<string>();
  protected readonly category = computed(() => this.market.category(this.rayon() ?? ''));
  protected readonly regions = [{ value: '', label: this.t('common.allRegions') }, ...asOptions(this.market.config.regions)];
  protected readonly sorts: Array<{ value: AdSort; label: string }> = [
    { value: 'recent', label: this.t('sort.recent') }, { value: 'popular', label: this.t('sort.popular') }, { value: 'price-asc', label: this.t('sort.priceAsc') }, { value: 'price-desc', label: this.t('sort.priceDesc') },
  ];
  protected readonly page = new Load(() => {
    const max = this.market.toMinor(this.max() ?? '');
    return this.api.get<AdPage>('/market/listings', { q: this.q(), category: this.rayon(), region: this.region(), max: Number.isNaN(max) ? null : max, sort: this.tri(), page: this.p() });
  }, false);

  constructor() {
    super();
    effect(() => {
      void [this.q(), this.rayon(), this.region(), this.max(), this.tri(), this.p()];
      void this.page.run();
    });
  }

  protected apply(e: Event) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<string, string>;
    this.go({ q: f['q']?.trim() || null, region: f['region'] || null, max: f['max']?.replace(/[^\d.,]/g, '') || null, tri: f['tri'] === 'recent' ? null : f['tri'] });
  }
  protected go(changes: Record<string, unknown>) {
    void this.router.navigate(['/annonces'], { queryParams: { p: null, ...changes }, queryParamsHandling: 'merge' });
  }
  protected readonly turn = (p: number) => { this.go({ p: p > 1 ? p : null }); scrollTo({ top: 0 }); };
}

/** Fiche. Le numéro ne sort du serveur qu'au moment où quelqu'un veut appeler ou écrire (R-PA-6). */
@Component({
  selector: 'gm-listing',
  imports: [RouterLink, Field, Icon, Photo, Problem, Tile, Wait],
  changeDetection: OnPush,
  template: `<div class="wrap stack" style="--gap:14px;padding-block:14px 90px"><nav class="crumbs" [attr.aria-label]="t('common.crumbs')"><a routerLink="/">{{ t('nav.home') }}</a><a routerLink="/annonces">{{ t('nav.listings') }}</a>@if (category(); as c) { <a routerLink="/annonces" [queryParams]="{ rayon: c.code }">{{ c.label }}</a> }</nav>
    <gm-wait [of]="load" />
    @if (load.data(); as l) { <div class="detail"><div><div class="showcase" [style.--c]="colors[l.color]"><gm-photo [photo]="l.photos[shown()]" [art]="l.art" [alt]="l.title" [eager]="true" /></div>
        @if (l.photos.length > 1) { <div class="thumbs" [style.--c]="colors[l.color]">@for (ph of l.photos; track ph) { <button type="button" [attr.aria-pressed]="$index === shown()" [attr.aria-label]="t('listing.photo', { n: $index + 1 })" (click)="shown.set($index)"><img [src]="photo(ph)" alt="" /></button> }</div> }</div>
      <div class="stack" style="--gap:22px"><div class="stack" style="--gap:12px"><h1 style="overflow-wrap:anywhere">{{ l.title }}</h1><div class="row" style="--gap:8px 18px"><span class="row strong" style="--gap:6px"><gm-icon name="pin" />{{ place(l) }}</span><span class="muted">{{ t('listing.since', { date: market.date(l.publishedAt) }) }}</span></div></div>
        <strong class="num" style="font-size:clamp(38px,4vw,54px)">{{ market.money(l.priceMinor) }}</strong>
        @if (l.sold) { <p class="card strong" [style.background]="colors.sky">{{ t('listing.sold') }}</p> }
        @else { <div class="row"><button type="button" class="btn" style="flex:1 1 200px" [disabled]="busy()" (click)="write(l)"><gm-icon name="message" />WhatsApp</button><button type="button" class="btn outline" style="flex:1 1 200px" [disabled]="busy()" (click)="call()"><gm-icon name="phone" />{{ phone() ? market.phone(phone()!) : t('common.call') }}</button></div> }
        @if (l.about) { <p style="font-size:18px;max-width:52ch;white-space:pre-line;overflow-wrap:anywhere">{{ l.about }}</p> }
        <div class="card stack" style="--gap:12px"><p>{{ t('listing.care') }}</p>
          @if (reported()) { <p class="strong" role="status">{{ t('report.sent') }}</p> }
          @else if (reporting()) { <form class="stack" (submit)="report($event)"><gm-field name="reason" [label]="t('report.why')" [options]="reasons" [value]="reasons[0]!.value" /><gm-field name="body" [label]="t('report.more')" [long]="true" [max]="1000" /><gm-problem [text]="problem()" /><div class="row"><button class="btn mini" [disabled]="busy()">{{ t('common.send') }}</button><button type="button" class="btn mini light" (click)="reporting.set(false)">{{ t('common.cancel') }}</button></div></form> }
          @else { <button type="button" class="link plain" style="align-self:flex-start" (click)="reporting.set(true)"><gm-icon name="shield" />{{ t('report.cta') }}</button> }</div></div></div>
      @if (l.sameSeller.length) { <section class="stack" style="--gap:24px;padding-top:50px"><h2>{{ t('listing.same') }}</h2><div class="grid">@for (s of l.sameSeller; track s.id) { <gm-tile [item]="s" /> }</div></section> }
      @if (l.similar.length) { <section class="stack" style="--gap:24px;padding-top:50px"><h2>{{ t('listing.similar') }}</h2><div class="grid">@for (s of l.similar; track s.id) { <gm-tile [item]="s" /> }</div></section> } }</div>`,
})
export class ListingPageView extends Page {
  readonly id = input.required<string>();
  private readonly titles = inject(PageTitles);
  protected readonly shown = signal(0);
  protected readonly phone = signal<string | null>(null);
  protected readonly reporting = signal(false);
  protected readonly reported = signal(false);
  protected readonly load = new Load(() => this.api.get<AdPublic>(`/market/listings/${this.id()}`), false);
  protected readonly category = computed(() => this.market.category(this.load.data()?.categoryCode ?? ''));
  protected readonly photo = photoUrl;
  protected readonly place = placeOf;
  protected readonly reasons: Array<{ value: AdReportInput['reason']; label: string }> = (['SCAM', 'UNAVAILABLE', 'WRONG', 'FORBIDDEN', 'OTHER'] as const).map((value) => ({ value, label: this.t('reportReason.' + value) }));

  constructor() {
    super();
    effect(() => {
      this.id();
      this.load.data.set(undefined);
      this.shown.set(0);
      this.phone.set(null);
      this.reporting.set(false);
      this.reported.set(false);
      void this.load.run().then(() => { const l = this.load.data(); if (l) this.titles.set(l.title); });
    });
  }

  /** Donne le numéro, puis ouvre l'application ; la page reste ouverte quand le navigateur le permet. */
  private reach(open: (phone: string) => void) {
    void this.act(async () => {
      if (!this.phone()) this.phone.set((await this.api.post<AdContact>(`/market/listings/${this.id()}/contact`)).phone);
      const phone = this.phone();
      if (phone) open(phone);
    });
  }
  protected write(l: AdCard) {
    this.reach((phone) => {
      const url = whatsapp(phone, this.t('listing.message', { title: l.title, link: location.href }));
      if (!window.open(url, '_blank')) location.assign(url);
    });
  }
  protected call() {
    this.reach((phone) => location.assign(`tel:${phone}`));
  }
  protected report(e: Event) {
    const { reason, body } = this.fields(e);
    void this.act(async () => { await this.api.post(`/market/listings/${this.id()}/report`, { reason, body }); this.reported.set(true); }, true);
  }
}
