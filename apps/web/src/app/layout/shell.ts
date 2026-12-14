import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Session } from '../core/auth/session';
import { PwaInstall } from '../core/pwa/install';
import { Avatar, Icon, Sheet, type IconName } from '../shared/ui';

/** Un onglet couvre plusieurs rubriques : « Production » reste allumé sur les œufs, couveuses, lots et reproducteurs. */
interface Tab { path: string; label: string; icon: IconName; prefixes: string[] }

const TABS: Tab[] = [
  { path: '/', label: 'Accueil', icon: 'home', prefixes: ['/alertes', '/activite', '/synchronisation', '/plus', '/compte', '/sante', '/parametres'] },
  { path: '/oeufs', label: 'Production', icon: 'layers', prefixes: ['/oeufs', '/couveuses', '/chargements', '/sorties', '/lots', '/reproducteurs', '/groupes', '/animaux'] },
  { path: '/ventes', label: 'Ventes', icon: 'tag', prefixes: ['/ventes', '/clients'] },
  { path: '/argent', label: 'Finances', icon: 'wallet', prefixes: ['/argent', '/stocks', '/bilans'] },
];

interface QuickAdd { path: string; label: string; icon: IconName; badge: 'plus' | 'minus' }

/** Feuille « Ajouter », rangée comme la maquette : l'argent d'abord, puis la production. */
const QUICK: Array<{ title: string; items: QuickAdd[] }> = [
  { title: 'Argent', items: [
    { path: '/ventes/rapide', label: 'Vente', icon: 'cash', badge: 'plus' },
    { path: '/argent/depense', label: 'Dépense', icon: 'wallet', badge: 'minus' },
    { path: '/ventes/commandes/nouvelle', label: 'Commande', icon: 'calendar', badge: 'plus' },
  ] },
  { title: 'Production', items: [
    { path: '/oeufs/ponte', label: 'Ponte', icon: 'egg', badge: 'plus' },
    { path: '/lots/deces', label: 'Décès', icon: 'chick', badge: 'minus' },
    { path: '/sante/episodes/nouveau', label: 'Santé', icon: 'heart', badge: 'plus' },
  ] },
];

/** Cadre de l'application : barre d'onglets avec « + » central (mobile) ou colonne (grand écran), et installation PWA. */
@Component({
  selector: 'gg-shell',
  imports: [RouterOutlet, RouterLink, Icon, Sheet, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">Aller au contenu</a>
    <div class="lg:flex">
      <!-- Grand écran : colonne de navigation -->
      <nav class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 border-r border-line bg-white p-3 lg:flex" aria-label="Navigation principale">
        <div class="mb-4 flex items-center gap-3 px-2 pt-2">
          <img src="brand/mark.png" width="219" height="240" alt="" class="h-10 w-auto shrink-0" />
          <div class="min-w-0"><p class="truncate font-display text-[16px] font-bold">{{ session.farm()?.name }}</p><p class="text-[13px] text-detail">Guett Gui</p></div>
        </div>
        @for (t of tabs; track t.path) {
          <a [routerLink]="t.path" [attr.aria-current]="active() === t.path ? 'page' : null"
            class="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-[15px] text-text hover:bg-tile-2"
            [class.!bg-brand-tint]="active() === t.path" [class.!text-brand-text]="active() === t.path" [class.font-semibold]="active() === t.path">
            <gg-icon [name]="t.icon" [size]="22" />{{ t.label }}
          </a>
        }
        @if (session.canWrite()) {
          <button type="button" class="btn btn-primary mt-4 !min-h-12 !text-[15px]" (click)="addOpen.set(true)"><gg-icon name="plus" [size]="20" [stroke]="2.25" />Ajouter</button>
        }
        @if (pwa.canInstall()) {
          <button type="button" class="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium text-brand-text hover:bg-brand-tint" (click)="pwa.prompt()">
            <gg-icon name="download" [size]="22" />Installer l’application
          </button>
        }
        <a routerLink="/plus" class="mt-auto flex items-center gap-3 rounded-2xl p-2 hover:bg-tile-2">
          <gg-avatar [name]="session.me()?.user?.fullName ?? '?'" [size]="38" />
          <div class="min-w-0"><p class="truncate text-[15px] font-medium">{{ session.me()?.user?.fullName }}</p><p class="text-[13px] text-detail">{{ roleLabel() }}</p></div>
        </a>
      </nav>

      <main id="main" class="min-h-dvh flex-1" [class.pb-[110px]]="chrome()" tabindex="-1">
        <router-outlet />
      </main>
    </div>

    @if (chrome()) {
      @if (pwa.showBanner()) {
        <div class="fixed inset-x-3 z-20 mx-auto flex max-w-[536px] items-center gap-3 rounded-[22px] border border-line bg-white/95 p-3 pr-2 shadow-[0_8px_24px_rgb(31_32_36/0.08)] backdrop-blur lg:hidden"
          style="bottom: calc(92px + env(safe-area-inset-bottom))" role="region" aria-label="Installer l’application">
          <img src="icons/icon-192.png" width="44" height="44" alt="" class="size-11 shrink-0 rounded-xl" />
          <div class="min-w-0 flex-1">
            <p class="text-[14px] font-semibold">Installer Guett Gui</p>
            <p class="text-[12px] leading-4 text-detail">Sur l’écran d’accueil, même sans réseau</p>
          </div>
          <button type="button" class="btn btn-primary !min-h-10 !w-auto shrink-0 !rounded-xl !px-4 !text-[14px]" (click)="pwa.prompt()">Installer</button>
          <button type="button" class="flex size-9 shrink-0 items-center justify-center rounded-full text-detail hover:bg-tile" aria-label="Plus tard" (click)="pwa.dismiss()"><gg-icon name="close" [size]="18" /></button>
        </div>
      }
      <nav class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Navigation principale">
        <ul class="mx-auto grid h-[64px] max-w-[560px] grid-cols-5 items-center px-1">
          @for (t of tabs; track t.path; let i = $index) {
            @if (i === 2) {
              <li class="flex justify-center">
                @if (session.canWrite()) {
                  <button type="button" class="-mt-5 flex size-14 items-center justify-center rounded-full bg-action text-white shadow-fab ring-4 ring-canvas hover:bg-action-hover active:scale-95"
                    aria-label="Ajouter" (click)="addOpen.set(true)"><gg-icon name="plus" [size]="28" [stroke]="2.25" /></button>
                }
              </li>
            }
            <li>
              <a [routerLink]="t.path" [attr.aria-current]="active() === t.path ? 'page' : null"
                class="flex h-full flex-col items-center justify-center gap-0.5 text-[11px]"
                [class.text-brand-text]="active() === t.path" [class.font-semibold]="active() === t.path" [class.text-detail]="active() !== t.path">
                <span class="flex h-[30px] w-[52px] items-center justify-center rounded-full transition-colors" [class.bg-brand-tint]="active() === t.path"><gg-icon [name]="t.icon" [size]="23" /></span>
                {{ t.label }}
              </a>
            </li>
          }
        </ul>
      </nav>
    }

    <gg-sheet [(open)]="addOpen" title="Ajouter">
      @for (g of quick; track g.title) {
        <p class="mb-2 mt-1 px-1 text-[13px] font-semibold text-detail">{{ g.title }}</p>
        <div class="mb-4 grid grid-cols-3 gap-3">
          @for (q of g.items; track q.path) {
            <a [routerLink]="q.path" (click)="addOpen.set(false)" class="flex h-[100px] flex-col items-center justify-center gap-2 rounded-card border border-line bg-white text-[15px] font-medium hover:bg-tile-2">
              <span class="tile"><gg-icon [name]="q.icon" [size]="24" [badge]="q.badge" /></span>{{ q.label }}
            </a>
          }
        </div>
      }
    </gg-sheet>

  `,
})
export class Shell {
  protected readonly session = inject(Session);
  protected readonly pwa = inject(PwaInstall);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly tabs = TABS;
  protected readonly quick = QUICK;
  protected readonly addOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** Onglet allumé : celui dont une rubrique préfixe l'adresse courante, sinon Accueil. */
  protected readonly active = computed(() => {
    const path = this.url().split(/[?#]/)[0] ?? '/';
    const tab = TABS.find((t) => t.path !== '/' && t.prefixes.some((p) => path === p || path.startsWith(p + '/')));
    return tab?.path ?? '/';
  });

  /** Les écrans de saisie masquent la barre du bas (data: { chrome: false }). */
  protected readonly chrome = computed(() => {
    this.url();
    let r = this.route.snapshot;
    while (r.firstChild) r = r.firstChild;
    return r.data['chrome'] !== false;
  });

  protected readonly roleLabel = computed(() => ({ ADMIN: 'Administrateur', MANAGER: 'Gérant', VIEWER: 'Lecture seule' })[this.session.role() ?? 'VIEWER']);
}
