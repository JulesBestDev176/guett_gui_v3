import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Session } from '../core/auth/session';
import { PwaInstall } from '../core/pwa/install';
import { Avatar, Icon, Sheet, type IconName } from '../shared/ui';

interface Tab { path: string; label: string; icon: IconName; exact?: boolean }

const TABS: Tab[] = [
  { path: '/', label: 'Aujourd’hui', icon: 'home', exact: true },
  { path: '/oeufs', label: 'Œufs', icon: 'egg' },
  { path: '/couveuses', label: 'Couveuses', icon: 'incubator' },
  { path: '/lots', label: 'Lots', icon: 'chick' },
  { path: '/plus', label: 'Plus', icon: 'grid' },
];

interface QuickAdd { path: string; label: string; icon: IconName; badge: 'plus' | 'minus' }

const QUICK: QuickAdd[] = [
  { path: '/oeufs/ponte', label: 'Ponte', icon: 'egg', badge: 'plus' },
  { path: '/lots/deces', label: 'Décès', icon: 'chick', badge: 'minus' },
  { path: '/ventes/rapide', label: 'Vente', icon: 'cash', badge: 'plus' },
  { path: '/argent/depense', label: 'Dépense', icon: 'cash', badge: 'minus' },
  { path: '/ventes/commandes/nouvelle', label: 'Commande', icon: 'calendar', badge: 'plus' },
];

/** Cadre de l'application : barre du bas (mobile) ou colonne (grand écran), bouton « + » et feuille « Ajouter ». */
@Component({
  selector: 'gg-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Sheet, Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">Aller au contenu</a>
    <div class="lg:flex">
      <!-- Grand écran : colonne de navigation -->
      <nav class="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-line bg-white p-3 lg:flex" aria-label="Navigation principale">
        <div class="mb-4 flex items-center gap-2 px-2 pt-2">
          <img src="brand/mark.png" width="192" height="181" alt="" class="h-9 w-auto shrink-0" />
          <div class="min-w-0"><p class="truncate font-semibold">{{ session.farm()?.name }}</p><p class="text-[13px] text-detail">Guett Gui</p></div>
        </div>
        @for (t of tabs; track t.path) {
          <a [routerLink]="t.path" routerLinkActive="!bg-tile !text-action font-semibold" [routerLinkActiveOptions]="{ exact: !!t.exact }"
            class="flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] text-text hover:bg-tile-2">
            <gg-icon [name]="t.icon" [size]="22" />{{ t.label }}
          </a>
        }
        @if (session.canWrite()) {
          <button type="button" class="btn btn-primary mt-4 !min-h-12 !text-[15px]" (click)="addOpen.set(true)"><gg-icon name="plus" [size]="20" [stroke]="2.25" />Ajouter</button>
        }
        @if (pwa.canInstall()) {
          <button type="button" class="flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] text-action hover:bg-tile-2" (click)="pwa.prompt()">
            <gg-icon name="download" [size]="22" />Installer l'application
          </button>
        }
        <a routerLink="/compte" class="mt-auto flex items-center gap-3 rounded-xl p-2 hover:bg-tile-2">
          <gg-avatar [name]="session.me()?.user?.fullName ?? '?'" [size]="36" />
          <div class="min-w-0"><p class="truncate text-[15px] font-medium">{{ session.me()?.user?.fullName }}</p><p class="text-[13px] text-detail">{{ roleLabel() }}</p></div>
        </a>
      </nav>

      <main id="main" class="min-h-dvh flex-1" [class.pb-[96px]]="chrome()" tabindex="-1">
        <router-outlet />
      </main>
    </div>

    @if (chrome()) {
      @if (pwa.canInstall()) {
        <div class="fixed bottom-[78px] inset-x-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-white px-4 py-3 lg:hidden">
          <div class="min-w-0">
            <p class="text-[14px] font-semibold">Installer Guett Gui</p>
            <p class="text-[12px] text-detail">Accès rapide depuis votre écran d'accueil</p>
          </div>
          <button type="button" class="btn btn-primary shrink-0 !min-h-9 !px-4 !text-[13px]" (click)="pwa.prompt()">Installer</button>
        </div>
      }
      @if (session.canWrite()) {
        <button type="button" [class]="pwa.canInstall() ? 'fixed bottom-[172px] right-4 z-30 flex size-16 items-center justify-center rounded-full bg-action text-white shadow-fab hover:bg-action-hover lg:hidden' : 'fixed bottom-[96px] right-4 z-30 flex size-16 items-center justify-center rounded-full bg-action text-white shadow-fab hover:bg-action-hover lg:hidden'"
          aria-label="Ajouter" (click)="addOpen.set(true)"><gg-icon name="plus" [size]="30" [stroke]="2.25" /></button>
      }
      <nav class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Navigation principale">
        <ul class="mx-auto grid h-[78px] max-w-[560px] grid-cols-5">
          @for (t of tabs; track t.path) {
            <li>
              <a [routerLink]="t.path" routerLinkActive #rla="routerLinkActive" [routerLinkActiveOptions]="{ exact: !!t.exact }"
                [attr.aria-current]="rla.isActive ? 'page' : null"
                class="flex h-full flex-col items-center justify-center gap-1 text-[12px]" [class.text-action]="rla.isActive" [class.font-semibold]="rla.isActive" [class.text-detail]="!rla.isActive">
                <span class="flex h-[30px] w-[52px] items-center justify-center rounded-full" [class.bg-tile]="rla.isActive"><gg-icon [name]="t.icon" [size]="24" /></span>
                {{ t.label }}
              </a>
            </li>
          }
        </ul>
      </nav>
    }

    <gg-sheet [(open)]="addOpen" title="Ajouter">
      <div class="grid grid-cols-3 gap-3">
        @for (q of quick; track q.path) {
          <a [routerLink]="q.path" (click)="addOpen.set(false)" class="flex h-[104px] flex-col items-center justify-center gap-2 rounded-card border border-line bg-white text-[15px] font-medium hover:bg-tile-2">
            <gg-icon [name]="q.icon" [size]="30" [badge]="q.badge" />{{ q.label }}
          </a>
        }
      </div>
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

  /** Les écrans de saisie masquent la barre du bas (data: { chrome: false }). */
  protected readonly chrome = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.deepest()),
    ),
    { initialValue: this.deepest() },
  );

  protected readonly roleLabel = computed(() => ({ ADMIN: 'Administrateur', MANAGER: 'Gérant', VIEWER: 'Lecture seule' })[this.session.role() ?? 'VIEWER']);

  private deepest(): boolean {
    let r = this.route.snapshot;
    while (r.firstChild) r = r.firstChild;
    return r.data['chrome'] !== false;
  }
}
