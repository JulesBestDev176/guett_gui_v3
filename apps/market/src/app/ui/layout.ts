import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Cart } from '../core/cart';
import { Page } from '../core/page';
import { Scroll } from '../core/scroll';
import { Session } from '../core/session';
import { Icon } from './icon';

/** En-tête et pied des pages publiques. */
@Component({
  selector: 'gm-site',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip" href="#content" (click)="skip($event)">{{ t('nav.skip') }}</a>
    <header class="top" [class.stuck]="stuck()"><div class="wrap"><a class="brand" routerLink="/"><img src="logo.png" alt="" width="28" height="31" />Ngunu gui</a>
      <nav class="menu" [attr.aria-label]="t('nav.main')">@for (l of links; track l.path) { <a class="link" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ t(l.label) }}</a> }</nav>
      <a class="link hide-m" style="margin-right:10px" [routerLink]="session.home()"><gm-icon name="user" />{{ firstName() ?? t('nav.login') }}</a>
      <a class="btn mini" routerLink="/panier"><gm-icon name="cart" /><span>{{ t('nav.cart') }}</span>@if (cart.count()) { <span class="count">{{ cart.count() }}</span> }</a>
      <button #burger type="button" class="round burger" style="background:#fff" [attr.aria-expanded]="open()" [attr.aria-label]="t('nav.open')" (click)="toggle(true)"><gm-icon name="menu" [size]="24" /></button></div></header>
    @if (open()) {
      <div class="drawer" role="dialog" aria-modal="true" [attr.aria-label]="t('nav.menu')" data-lenis-prevent><div class="row between" style="margin-bottom:18px"><span class="brand"><img src="logo.png" alt="" width="28" height="31" />Ngunu gui</span><button #closer type="button" class="round dark" [attr.aria-label]="t('nav.close')" (click)="toggle(false)"><gm-icon name="close" [size]="24" /></button></div>
        <a routerLink="/">{{ t('nav.home') }}</a>@for (l of links; track l.path) { <a [routerLink]="l.path">{{ t(l.label) }}</a> }<a routerLink="/suivi">{{ t('nav.track') }}</a>
        <a class="btn" style="margin-top:20px" [routerLink]="session.home()">{{ session.me() ? t('nav.space') : t('nav.login') }}</a></div>
    }
    <main id="content" tabindex="-1" #content><router-outlet /></main>
    <footer class="footer"><div class="wrap section stack" style="--gap:36px"><div class="cols">
      <div class="stack" style="--gap:12px"><a class="brand" routerLink="/">Ngunu gui</a><p style="max-width:36ch;color:#dfe8e1">{{ t('footer.tagline') }}</p></div>
      <nav aria-labelledby="f-buy"><h3 id="f-buy">{{ t('footer.buy') }}</h3><a routerLink="/annonces">{{ t('footer.all') }}</a><a routerLink="/eleveurs">{{ t('footer.farmers') }}</a><a routerLink="/suivi">{{ t('nav.track') }}</a></nav>
      <nav aria-labelledby="f-sell"><h3 id="f-sell">{{ t('footer.sell') }}</h3><a routerLink="/ouvrir">{{ t('footer.open') }}</a><a routerLink="/vendeur">{{ t('footer.seller') }}</a></nav>
      <nav aria-labelledby="f-site"><h3 id="f-site">Ngunu gui</h3><a routerLink="/aide">{{ t('footer.help') }}</a><a routerLink="/a-propos">{{ t('footer.about') }}</a><a routerLink="/conditions">{{ t('footer.terms') }}</a><a routerLink="/vie-privee">{{ t('footer.privacy') }}</a></nav></div></div></footer>`,
})
export class SiteLayout extends Page {
  protected readonly session = inject(Session);
  protected readonly cart = inject(Cart);
  private readonly scroll = inject(Scroll);
  protected readonly open = signal(false);
  protected readonly stuck = signal(false);
  private readonly burger = viewChild<ElementRef<HTMLButtonElement>>('burger');
  private readonly closer = viewChild<ElementRef<HTMLButtonElement>>('closer');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  protected readonly firstName = computed(() => this.session.me()?.user.fullName.split(' ')[0]);
  protected readonly links = [{ path: '/annonces', label: 'nav.listings' }, { path: '/eleveurs', label: 'nav.farmers' }, { path: '/vendre', label: 'nav.sell' }, { path: '/aide', label: 'nav.help' }];

  constructor() {
    super();
    this.scroll.start();
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => { if (e instanceof NavigationEnd) this.toggle(false); });
    effect(() => this.closer()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => this.scroll.stop());
  }

  @HostListener('window:scroll')
  protected onScroll() {
    this.stuck.set(scrollY > 30);
  }
  @HostListener('document:keydown.escape')
  protected onEscape() {
    if (this.open()) this.toggle(false, true);
  }

  protected toggle(open: boolean, focus = !open) {
    if (this.open() === open) return;
    this.open.set(open);
    this.scroll.hold(open);
    if (!open && focus) this.burger()?.nativeElement.focus({ preventScroll: true });
  }
  protected skip(e: Event) {
    e.preventDefault();
    this.content().nativeElement.focus();
  }
}

type SpaceKind = 'account' | 'seller' | 'admin';
const NAV: Record<SpaceKind, Array<{ path: string; label: string; icon: Icon['name'] extends () => infer N ? N : never }>> = {
  account: [
    { path: '/compte', label: 'space.home', icon: 'grid' }, { path: '/compte/commandes', label: 'space.orders', icon: 'box' }, { path: '/compte/favoris', label: 'space.favorites', icon: 'heart' },
    { path: '/compte/adresses', label: 'space.addresses', icon: 'pin' }, { path: '/compte/profil', label: 'space.profile', icon: 'user' },
  ],
  seller: [
    { path: '/vendeur', label: 'space.home', icon: 'grid' }, { path: '/vendeur/commandes', label: 'space.orders', icon: 'box' }, { path: '/vendeur/annonces', label: 'space.listings', icon: 'photo' },
    { path: '/vendeur/livraison', label: 'space.delivery', icon: 'truck' }, { path: '/vendeur/ventes', label: 'space.sales', icon: 'chart' }, { path: '/vendeur/clients', label: 'space.customers', icon: 'user' },
    { path: '/vendeur/avis', label: 'space.reviews', icon: 'star' }, { path: '/vendeur/boutique', label: 'space.shop', icon: 'home' },
  ],
  admin: [
    { path: '/admin', label: 'space.overview', icon: 'grid' }, { path: '/admin/eleveurs', label: 'space.farmers', icon: 'shield' }, { path: '/admin/acheteurs', label: 'space.buyers', icon: 'user' },
    { path: '/admin/annonces', label: 'space.listings', icon: 'photo' }, { path: '/admin/commandes', label: 'space.orders', icon: 'box' }, { path: '/admin/messages', label: 'space.messages', icon: 'message' },
  ],
};
const LOOK: Record<SpaceKind, string> = { account: '--side-bg:#5a2417;--side-on:#ffc9b5', seller: '--side-bg:#0b3d2a;--side-on:#d8f36a', admin: '--side-bg:#16264d;--side-on:#b7dcff' };

/** Cadre des espaces connectés : menu à gauche sur un écran large, en bandeau sur un téléphone. */
@Component({
  selector: 'gm-space',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="space" [attr.style]="look">
    <div class="mobile-bar"><a class="brand" routerLink="/"><img src="logo.png" alt="" class="logo" />Ngunu gui</a><button type="button" class="round" [attr.aria-label]="t('space.logout')" (click)="session.logout()"><gm-icon name="exit" /></button></div>
    <aside #side class="side"><a class="brand" routerLink="/"><img src="logo.png" alt="" class="logo" />Ngunu gui</a>
      <nav [attr.aria-label]="t('nav.space')">@for (l of links; track l.path) { <a [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l === links[0] }"><gm-icon [name]="l.icon" />{{ t(l.label) }}</a> }
        @for (l of others(); track l.path) { <a [routerLink]="l.path"><gm-icon name="next" />{{ l.label }}</a> }</nav>
      <div class="me"><span class="avatar">{{ letters() }}</span><div style="flex:1"><strong>{{ name() }}</strong><br /><span class="small">{{ session.me()?.shop?.name }}</span></div><button type="button" class="round" style="background:rgba(255,255,255,.14);color:#fff" [attr.aria-label]="t('space.logout')" (click)="session.logout()"><gm-icon name="exit" /></button></div></aside>
    <main class="desk" id="content" tabindex="-1"><router-outlet /></main></div>`,
})
export class SpaceLayout extends Page {
  protected readonly session = inject(Session);
  private readonly kind = (this.router.currentNavigation()?.finalUrl ?? this.router.parseUrl(location.pathname)).toString().match(/\/(compte|vendeur|admin)/)?.[1] as 'compte' | 'vendeur' | 'admin';
  private readonly role: SpaceKind = ({ compte: 'account', vendeur: 'seller', admin: 'admin' } as const)[this.kind];
  protected readonly links = NAV[this.role];
  protected readonly look = LOOK[this.role];
  protected readonly name = computed(() => this.session.me()?.user.fullName ?? '');
  protected readonly letters = computed(() => this.name().split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase());
  private readonly side = viewChild.required<ElementRef<HTMLElement>>('side');

  constructor() {
    super();
    // Sur un téléphone le menu défile : la page ouverte y reste visible.
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => { if (e instanceof NavigationEnd) setTimeout(() => this.showCurrent()); });
    afterNextRender(() => this.showCurrent());
  }
  private showCurrent() {
    const side = this.side().nativeElement;
    const link = side.querySelector<HTMLElement>('[aria-current]');
    if (link) side.scrollLeft = link.offsetLeft - (side.clientWidth - link.clientWidth) / 2;
  }

  /** Une même personne peut acheter, vendre et administrer. */
  protected readonly others = computed(() => {
    const me = this.session.me();
    return [
      ...(this.role !== 'account' ? [{ path: '/compte', label: this.t('space.toAccount') }] : []),
      ...(this.role !== 'seller' && me?.shop ? [{ path: '/vendeur', label: this.t('space.toShop') }] : []),
      ...(this.role !== 'admin' && me?.admin ? [{ path: '/admin', label: this.t('space.toAdmin') }] : []),
    ];
  });
}
