import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MarketArt, ShopPublic } from '@guettgui/contracts';
import { PageTitles } from '../core/i18n';
import { initials, whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { Hero, type HeroPlace } from '../ui/hero';
import { ArtImage, Icon } from '../ui/icon';
import { Empty, ReviewCard, Tile, Wait } from '../ui/parts';

/** Le décor de départ dépend de ce que la ferme élève : poulailler, pâturage ou marché. */
const SCENE: Partial<Record<MarketArt, number>> = { rabbit: 2, feed: 2, basket: 2, sheep: 1, ram: 1, goat: 1, cow: 1 };

@Component({
  selector: 'gm-shop',
  imports: [RouterLink, ArtImage, Empty, Hero, Icon, ReviewCard, Tile, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<gm-wait [of]="load" />
    @if (load.data(); as s) {
      <gm-hero [places]="places()" [label]="s.name"><div><a class="link small" routerLink="/eleveurs"><gm-icon name="back" [size]="18" />{{ t('home.allFarmers') }}</a><h1 style="overflow-wrap:anywhere">{{ s.name }}</h1></div><div class="stack" style="--gap:14px"><p>{{ s.about || t('shop.noAbout') }}</p><div class="row"><a class="btn" [href]="wa(s.phone)" target="_blank" rel="noopener"><gm-icon name="message" />WhatsApp</a><a class="btn light" [href]="'tel:' + s.phone"><gm-icon name="phone" />{{ t('common.call') }}</a></div></div></gm-hero>
      <section class="wrap facts"><div><span class="avatar" [style.--c]="colors[s.color]">{{ letters(s.ownerName) }}</span><span><strong>{{ s.ownerName }}</strong><br /><span class="small muted">{{ t('shop.since', { year: market.year(s.since) }) }}</span></span></div><div><gm-icon name="pin" [size]="28" /><span><strong>{{ s.city }}</strong><br /><span class="small muted">{{ t('shop.region', { region: s.region }) }}</span></span></div>
        <div><gm-icon name="star" [size]="28" /><span><strong>{{ s.rating ? t('shop.rating', { rating: market.decimal(s.rating) }) : t('shop.noRating') }}</strong><br /><span class="small muted">{{ t('shop.reviews', { count: s.reviews }) }}</span></span></div><div><gm-icon name="shield" [size]="28" /><span><strong>{{ s.verified ? t('shop.verified') : t('common.unverified') }}</strong><br /><span class="small muted">{{ t('shop.identity') }}</span></span></div></section>
      <section class="wrap stack" style="--gap:24px;padding-block:clamp(40px,5vw,72px) clamp(48px,7vw,100px)"><div class="row between"><h2>{{ t('shop.items') }}</h2>@if (categories().length > 1) { <div class="row" style="--gap:8px"><button type="button" class="chip" [attr.aria-pressed]="!only()" (click)="only.set('')">{{ t('common.all') }}</button>@for (c of categories(); track c.code) { <button type="button" class="chip" [attr.aria-pressed]="c.code === only()" (click)="only.set(c.code)">{{ c.label }}</button> }</div> }</div>
        @if (items().length) { <div class="grid stall">@for (l of items(); track l.id) { <gm-tile [item]="l" /> }</div> } @else { <gm-empty [art]="s.art" [title]="t('shop.none')" [text]="t('shop.noneText')" /> }</section>
      <section [style.background]="colors[s.color]" style="overflow:hidden"><div class="wrap section detail" style="align-items:center"><div class="stack"><h2>{{ t('shop.receive') }}</h2><div class="rates"><div class="line"><span>{{ t('shop.pickup', { city: s.city }) }}</span><strong class="num">{{ t('common.free') }}</strong></div>@for (z of s.zones; track z.id) { <div class="line"><span>{{ z.name }}<br /><span class="small">{{ z.delay }}</span></span><strong class="num">{{ z.feeMinor ? market.money(z.feeMinor) : t('common.free') }}</strong></div> }</div><p class="strong">{{ t('shop.payments', { list: payments() }) }}</p></div><gm-art name="truck" look="width:100%;height:clamp(220px,28vw,400px)" /></div></section>
      @if (s.lastReviews.length) { <section class="wrap section stack" style="--gap:24px"><h2>{{ t('shop.buyers') }}</h2><div class="farms">@for (r of s.lastReviews; track r.id) { <gm-review [review]="r" [tint]="$index % 3" /> }</div></section> }
    }`,
})
export class ShopPage extends Page {
  readonly slug = input.required<string>();
  private readonly titles = inject(PageTitles);
  protected readonly only = signal('');
  protected readonly load = new Load(() => this.api.get<ShopPublic>(`/market/shops/${encodeURIComponent(this.slug())}`), false);
  protected readonly categories = computed(() => this.market.config.categories.filter((c) => this.load.data()?.items.some((l) => l.categoryCode === c.code)));
  protected readonly items = computed(() => (this.load.data()?.items ?? []).filter((l) => !this.only() || l.categoryCode === this.only()));
  protected readonly payments = computed(() => this.market.config.paymentMethods.filter((m) => this.load.data()?.paymentCodes.includes(m.code)).map((m) => m.label).join(', '));
  protected readonly wa = whatsapp;
  protected readonly letters = initials;
  /** La promenade passe d'une annonce à l'autre, une couleur différente à chaque arrêt. */
  protected readonly places = computed<HeroPlace[]>(() => {
    const s = this.load.data();
    if (!s) return [];
    const first = SCENE[s.art] ?? 0;
    const spare = [this.colors.sky, this.colors.sun, this.colors.rose].filter((c) => c !== this.colors[s.color]);
    const stops = s.items.filter((l) => l.stock).slice(0, 3);
    return (stops.length ? stops : [null]).map((l, i) => ({ name: l?.title ?? s.name, scene: [first, first === 2 ? 0 : 2, 3][i] ?? 0, color: i ? spare[i - 1]! : this.colors[s.color] }));
  });

  constructor() {
    super();
    effect(() => {
      this.slug();
      this.only.set('');
      void this.load.run().then(() => { const s = this.load.data(); if (s) this.titles.set(s.name); });
    });
  }
}
