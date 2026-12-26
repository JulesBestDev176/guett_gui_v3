import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ListingPage, ShopCard } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Hero, type HeroPlace, Road } from '../ui/hero';
import { ArtImage, Icon } from '../ui/icon';
import { ShopTile, Tile, Wait } from '../ui/parts';

/** Invitation à vendre, en bas de l'accueil et de la page « Vendre ». */
@Component({
  selector: 'gm-sell-band',
  imports: [RouterLink, ArtImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="sell"><div class="wrap section stack" style="--gap:32px"><h2 style="max-width:16ch">{{ t('sell.title') }}</h2><div class="ways">
    <article class="way" [style.--c]="colors.lemon"><h3 style="font-size:34px">{{ t('sell.shopTitle') }}</h3><p>{{ t('sell.shopText') }}</p><a class="btn" routerLink="/ouvrir">{{ t('sell.open') }}</a><gm-art name="hen" /></article>
    <article class="way" [style.--c]="colors.sky"><h3 style="font-size:34px">{{ t('sell.bothTitle') }}</h3><p>{{ t('sell.bothText') }}</p><a class="btn" routerLink="/connexion" [queryParams]="{ suite: '/ouvrir' }">{{ t('sell.link') }}</a><gm-art name="sheep" /></article></div></div></section>`,
})
export class SellBand extends Page {}

@Component({
  selector: 'gm-home',
  imports: [RouterLink, ArtImage, Hero, Icon, Road, SellBand, ShopTile, Tile, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gm-hero [places]="places" [label]="t('nav.home')"><h1>{{ t('home.title') }}</h1><div class="stack"><p>{{ t('home.lead') }}</p>
      <form class="search" role="search" (submit)="search($event)"><label class="sr-only" for="q">{{ t('home.search') }}</label><input id="q" name="q" type="search" [placeholder]="t('home.searchHint')" autocomplete="off" /><button class="btn"><gm-icon name="search" /><span>{{ t('common.search') }}</span></button></form></div></gm-hero>
    <section class="wrap section stack" style="--gap:28px"><h2>{{ t('home.search') }}</h2><div class="categories">@for (c of market.config.categories; track c.code) { <a class="category" routerLink="/annonces" [queryParams]="{ rayon: c.code }" [style.background]="colors[c.color]"><gm-art [name]="c.art" />{{ c.label }}</a> }</div></section>
    <section class="wrap stack" style="--gap:28px;padding-bottom:clamp(48px,7vw,100px)"><div class="row between"><h2>{{ t('home.ready') }}</h2><a class="btn outline" routerLink="/annonces">{{ t('home.seeAll') }} <gm-icon name="arrow" /></a></div>
      <gm-wait [of]="listings" />@if (listings.data(); as page) { @if (page.items.length) { <div class="grid">@for (l of page.items.slice(0, 12); track l.id) { <gm-tile [item]="l" /> }</div> } @else { <p class="muted">{{ t('home.none') }}</p> } }</section>
    <gm-road />
    @if (shops.data()?.length) { <section class="wrap section stack" style="--gap:28px"><div class="row between"><h2>{{ t('home.farmers') }}</h2><a class="btn outline" routerLink="/eleveurs">{{ t('home.allFarmers') }} <gm-icon name="arrow" /></a></div><div class="farms">@for (s of best(); track s.id) { <gm-shop-card [shop]="s" /> }</div></section> }
    <gm-sell-band />`,
})
export class HomePage extends Page {
  protected readonly listings = new Load(() => this.api.get<ListingPage>('/market/listings', { inStock: true }));
  protected readonly shops = new Load(() => this.api.get<ShopCard[]>('/market/shops'));
  protected readonly best = computed(() => (this.shops.data() ?? []).slice(0, 6));
  protected readonly places: HeroPlace[] = [
    { name: this.t('place.farm'), scene: 0, color: this.colors.lemon }, { name: this.t('place.pasture'), scene: 1, color: this.colors.sky },
    { name: this.t('place.market'), scene: 2, color: this.colors.sun }, { name: this.t('place.town'), scene: 3, color: this.colors.rose },
  ];

  protected search(e: Event) {
    const { q } = this.fields(e);
    void this.router.navigate(['/annonces'], { queryParams: q ? { q } : {} });
  }
}
