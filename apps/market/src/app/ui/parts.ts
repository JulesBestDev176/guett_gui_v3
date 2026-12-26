import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdCard, AdStateCode, MarketArt } from '@guettgui/contracts';
import { photoUrl } from '../core/api';
import { type Load, Page } from '../core/page';
import { Seller } from '../core/seller';
import { ArtImage, Icon } from './icon';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Photo de l'annonce, ou dessin de la catégorie en attendant. */
@Component({
  selector: 'gm-photo',
  imports: [ArtImage],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `@if (photo(); as id) { <img [class]="kind() + ' cover'" [src]="url(id, small())" [alt]="alt()" [attr.loading]="eager() ? null : 'lazy'" decoding="async" /> } @else { <gm-art [name]="art()" [kind]="kind()" /> }`,
})
export class Photo {
  readonly photo = input.required<string | null | undefined>();
  readonly art = input.required<MarketArt>();
  readonly kind = input('photo');
  readonly alt = input('');
  readonly eager = input(false);
  readonly small = input(false);
  protected readonly url = photoUrl;
}

@Component({
  selector: 'gm-thumb',
  imports: [Photo],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="thumb" [style.--c]="color()"><gm-photo [photo]="photo()" [art]="art()" kind="" [small]="true" /></span>`,
})
export class Thumb {
  readonly photo = input.required<string | null | undefined>();
  readonly art = input.required<MarketArt>();
  readonly color = input.required<string>();
}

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

/** Annonce dans une liste : la carte mène à la fiche, le bouton vert écrit au vendeur. */
@Component({
  selector: 'gm-tile',
  imports: [RouterLink, Icon, Photo],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<article class="tile" [class.gone]="item().sold" [style.--c]="colors[item().color]">
    <gm-photo [photo]="item().photos[0]" [art]="item().art" [small]="true" />
    <div class="head"><h3><bdi>{{ item().title }}</bdi></h3><span>{{ place() }}</span></div>@if (item().sold) { <span class="badge sold">{{ t('state.SOLD') }}</span> }
    <a class="overlay" [routerLink]="['/annonces', item().id]" [attr.aria-label]="item().title + ', ' + place()"></a>
    <div class="foot"><strong class="num">{{ market.money(item().priceMinor) }}</strong>@if (!item().sold) { <button type="button" class="round chat" [disabled]="busy()" [attr.aria-label]="t('listing.write', { title: item().title })" (click)="write()"><gm-icon name="whatsapp" [size]="24" /></button> }</div>
  </article>`,
})
export class Tile extends Page {
  readonly item = input.required<AdCard>();
  private readonly seller = inject(Seller);
  protected readonly place = computed(() => this.market.place(this.item()));

  protected write() {
    const ad = this.item();
    void this.act(async () => this.seller.chat(await this.seller.phone(ad.id), ad));
  }
}

const STATE_COLORS: Record<AdStateCode, string> = { WAITING: '#ffd95c', REFUSED: '#ffc9dc', ONLINE: '#a8ebc4', ENDED: '#dfe6d8', SOLD: '#b7dcff', WITHDRAWN: '#dfe6d8', BLOCKED: '#ff9d7d' };

@Component({
  selector: 'gm-state',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="badge" [style.background]="tint[state()]">{{ t('state.' + state()) }}</span>`,
})
export class StateBadge extends Page {
  readonly state = input.required<AdStateCode>();
  protected readonly tint = STATE_COLORS;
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
