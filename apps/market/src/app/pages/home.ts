import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdPage } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Hero, type HeroPlace, Road } from '../ui/hero';
import { ArtImage, Icon } from '../ui/icon';
import { Tile, Wait } from '../ui/parts';

/** Invitation à publier, en bas de l'accueil : le prix et les étapes, sans détour. */
@Component({
  selector: 'gm-sell-band',
  imports: [RouterLink, ArtImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="sell"><div class="wrap section stack" style="--gap:32px"><h2 style="max-width:16ch">{{ t('sell.title') }}</h2><div class="ways">
    <article class="way" [style.--c]="colors.lemon">@if (market.config.offers[0]; as o) { <h3 class="num" style="font-size:clamp(44px,5vw,64px)">{{ o.amountMinor ? market.money(o.amountMinor) : t('offer.free') }}</h3><p>{{ market.free ? t('sell.free') : o.months === 1 ? t('sell.month') : t('sell.months', { count: o.months }) }}</p> }<a class="btn" routerLink="/publier">{{ t('publish.cta') }}</a><gm-art name="hen" /></article>
    <article class="way" [style.--c]="colors.sky"><h3 style="font-size:34px">{{ t('sell.noAccount') }}</h3><p>{{ t('sell.noAccountText') }}</p><a class="btn outline" routerLink="/mes-annonces">{{ t('nav.mine') }}</a><gm-art name="sheep" /></article></div></div></section>`,
})
export class SellBand extends Page {}

@Component({
  selector: 'gm-home',
  imports: [RouterLink, ArtImage, Hero, Icon, Road, SellBand, Tile, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gm-hero [places]="places" [label]="t('nav.home')"><h1>{{ t('home.title') }}</h1><div class="stack"><p>{{ t('home.lead') }}</p>
      <form class="search" role="search" (submit)="search($event)"><label class="sr-only" for="q">{{ t('home.search') }}</label><input id="q" name="q" type="search" [placeholder]="t('home.searchHint')" autocomplete="off" /><button class="btn"><gm-icon name="search" /><span>{{ t('common.search') }}</span></button></form></div></gm-hero>
    <section class="wrap section stack" style="--gap:28px"><h2>{{ t('home.search') }}</h2><div class="categories">@for (c of market.config.categories; track c.code) { <a class="category" routerLink="/annonces" [queryParams]="{ rayon: c.code }" [style.background]="colors[c.color]"><gm-art [name]="c.art" />{{ c.label }}</a> }</div></section>
    <section class="wrap stack" style="--gap:28px;padding-bottom:clamp(48px,7vw,100px)"><div class="row between"><h2>{{ t('home.latest') }}</h2><a class="btn outline" routerLink="/annonces">{{ t('home.seeAll') }} <gm-icon name="arrow" /></a></div>
      <gm-wait [of]="listings" />@if (listings.data(); as page) { @if (page.items.length) { <div class="grid">@for (l of page.items.slice(0, 12); track l.id) { <gm-tile [item]="l" /> }</div> } @else { <p class="muted">{{ t('home.none') }} <a class="strong" routerLink="/publier">{{ t('home.beFirst') }}</a></p> } }</section>
    <gm-road />
    <gm-sell-band />`,
})
export class HomePage extends Page {
  protected readonly listings = new Load(() => this.api.get<AdPage>('/market/listings'));
  protected readonly places: HeroPlace[] = [
    { name: this.t('place.farm'), scene: 0, color: this.colors.lemon }, { name: this.t('place.pasture'), scene: 1, color: this.colors.sky },
    { name: this.t('place.market'), scene: 2, color: this.colors.sun }, { name: this.t('place.town'), scene: 3, color: this.colors.rose },
  ];

  protected search(e: Event) {
    const { q } = this.fields(e);
    void this.router.navigate(['/annonces'], { queryParams: q ? { q } : {} });
  }
}
