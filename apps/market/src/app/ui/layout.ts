import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Language } from '../core/i18n';
import { Page } from '../core/page';
import { Scroll } from '../core/scroll';
import { Session } from '../core/session';
import { Icon, type IconName } from './icon';

/** En-tête et pied des pages publiques. */
@Component({
  selector: 'gm-site',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip" href="#content" (click)="skip($event)">{{ t('nav.skip') }}</a>
    <header class="top" [class.stuck]="stuck()"><div class="wrap"><a class="brand" routerLink="/"><img src="logo.png" [alt]="t('site.name')" width="120" height="52" /></a>
      <nav class="menu" [attr.aria-label]="t('nav.main')">@for (l of links; track l.path) { <a class="link" [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page">{{ t(l.label) }}</a> }</nav>
      @for (l of language.others; track l.code) { <button type="button" class="round lang" [lang]="l.code" [attr.aria-label]="l.name" (click)="language.use(l.code)">{{ l.short }}</button> }
      <a class="btn mini" routerLink="/publier"><gm-icon name="plus" />{{ t('nav.publish') }}</a>
      <button #burger type="button" class="round burger" style="background:#fff" [attr.aria-expanded]="open()" [attr.aria-label]="t('nav.open')" (click)="toggle(true)"><gm-icon name="menu" [size]="24" /></button></div></header>
    @if (open()) {
      <div class="drawer" role="dialog" aria-modal="true" [attr.aria-label]="t('nav.menu')" data-lenis-prevent><div class="row between" style="margin-bottom:18px"><span class="brand"><img src="logo.png" [alt]="t('site.name')" width="120" height="52" /></span><button #closer type="button" class="round dark" [attr.aria-label]="t('nav.close')" (click)="toggle(false)"><gm-icon name="close" [size]="24" /></button></div>
        <a routerLink="/">{{ t('nav.home') }}</a>@for (l of links; track l.path) { <a [routerLink]="l.path">{{ t(l.label) }}</a> }
        <a class="btn" style="margin-top:20px" routerLink="/publier">{{ t('publish.cta') }}</a>@for (l of language.others; track l.code) { <button type="button" class="btn light" [lang]="l.code" [attr.aria-label]="l.name" (click)="language.use(l.code)">{{ l.name }}</button> }</div>
    }
    <main id="content" tabindex="-1" #content><router-outlet /></main>
    <footer class="footer"><div class="wrap section stack" style="--gap:36px"><div class="cols">
      <div class="stack" style="--gap:12px"><a class="brand" routerLink="/"><img src="logo-light.png" [alt]="t('site.name')" width="120" height="52" /></a><p style="max-width:36ch;color:#dfe8e1">{{ t('footer.tagline') }}</p></div>
      <nav aria-labelledby="f-buy"><h3 id="f-buy">{{ t('footer.buy') }}</h3><a routerLink="/annonces">{{ t('footer.all') }}</a><a routerLink="/aide">{{ t('footer.help') }}</a></nav>
      <nav aria-labelledby="f-sell"><h3 id="f-sell">{{ t('footer.sell') }}</h3><a routerLink="/publier">{{ t('publish.cta') }}</a><a routerLink="/mes-annonces">{{ t('nav.mine') }}</a></nav>
      <nav aria-labelledby="f-site"><h3 id="f-site">{{ t('site.name') }}</h3><a routerLink="/a-propos">{{ t('footer.about') }}</a><a routerLink="/conditions">{{ t('footer.terms') }}</a><a routerLink="/vie-privee">{{ t('footer.privacy') }}</a><a routerLink="/admin">{{ t('footer.admin') }}</a>@for (l of language.others; track l.code) { <button type="button" class="link plain" [lang]="l.code" [attr.aria-label]="l.name" (click)="language.use(l.code)">{{ l.name }}</button> }</nav></div></div></footer>`,
})
export class SiteLayout extends Page {
  private readonly scroll = inject(Scroll);
  protected readonly language = inject(Language);
  protected readonly open = signal(false);
  protected readonly stuck = signal(false);
  private readonly burger = viewChild<ElementRef<HTMLButtonElement>>('burger');
  private readonly closer = viewChild<ElementRef<HTMLButtonElement>>('closer');
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  protected readonly links = [{ path: '/annonces', label: 'nav.listings' }, { path: '/mes-annonces', label: 'nav.mine' }, { path: '/aide', label: 'nav.help' }];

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

const NAV: Array<{ path: string; label: string; icon: IconName }> = [
  { path: '/admin', label: 'space.overview', icon: 'grid' }, { path: '/admin/paiements', label: 'space.payments', icon: 'check' }, { path: '/admin/annonces', label: 'space.listings', icon: 'photo' }, { path: '/admin/vendeurs', label: 'space.sellers', icon: 'people' }, { path: '/admin/categories', label: 'settings.categories', icon: 'tag' },
  { path: '/admin/signalements', label: 'space.reports', icon: 'shield' }, { path: '/admin/messages', label: 'space.messages', icon: 'message' }, { path: '/admin/reglages', label: 'space.settings', icon: 'settings' },
];

/** Cadre de l'administration : menu à gauche sur un écran large, en bandeau sur un téléphone. */
@Component({
  selector: 'gm-space',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="space">
    <div class="mobile-bar"><a class="brand" routerLink="/"><img src="logo-light.png" [alt]="t('site.name')" width="120" height="52" /></a><button type="button" class="round" [attr.aria-label]="t('space.logout')" (click)="session.logout()"><gm-icon name="exit" /></button></div>
    <aside #side class="side"><a class="brand" routerLink="/"><img src="logo-light.png" [alt]="t('site.name')" width="120" height="52" /></a>
      <nav [attr.aria-label]="t('space.admin')">@for (l of links; track l.path) { <a [routerLink]="l.path" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l === links[0] }"><gm-icon [name]="l.icon" />{{ t(l.label) }}</a> }
        <a routerLink="/"><gm-icon name="eye" />{{ t('space.site') }}</a>@for (l of language.others; track l.code) { <button type="button" [lang]="l.code" [attr.aria-label]="l.name" (click)="language.use(l.code)"><gm-icon name="globe" />{{ l.name }}</button> }</nav>
      <div class="me"><span class="avatar">{{ letters() }}</span><div style="flex:1"><strong>{{ name() }}</strong></div><button type="button" class="round" style="background:rgba(255,255,255,.14);color:#fff" [attr.aria-label]="t('space.logout')" (click)="session.logout()"><gm-icon name="exit" /></button></div></aside>
    <main class="desk" id="content" tabindex="-1"><router-outlet /></main></div>`,
})
export class SpaceLayout extends Page {
  protected readonly session = inject(Session);
  protected readonly language = inject(Language);
  protected readonly links = NAV;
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
    if (!link) return;
    const middle = (el: HTMLElement) => el.getBoundingClientRect().left + el.clientWidth / 2;
    side.scrollLeft += middle(link) - middle(side);
  }
}
