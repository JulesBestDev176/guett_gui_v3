import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Session } from '../core/auth/session';
import { PwaInstall } from '../core/pwa/install';
import { SubscriptionBanner } from './subscription-banner';
import { Avatar, Icon, type IconName } from '../shared/ui';
import { tr } from '../core/i18n/i18n';

/** Un onglet couvre plusieurs rubriques : « Élevage » reste allumé sur les œufs, couveuses, lots, santé et stocks. */
interface Tab { path: string; label: string; icon: IconName; prefixes: string[] }

const tabs = (): Tab[] => [
  { path: '/', label: tr('pages.shell.home'), icon: 'home', prefixes: [] },
  { path: '/elevage', label: tr('common.farm'), icon: 'hen', prefixes: ['/elevage', '/oeufs', '/couveuses', '/chargements', '/sorties', '/lots', '/reproducteurs', '/groupes', '/animaux', '/sante', '/stocks'] },
  { path: '/ventes', label: tr('common.sales'), icon: 'tag', prefixes: ['/ventes', '/clients'] },
  { path: '/argent', label: tr('common.money'), icon: 'wallet', prefixes: ['/argent', '/bilans'] },
];

/** Cadre de l'application : barre d'onglets avec l'assistant au centre (mobile) ou colonne (grand écran), et installation PWA. */
@Component({
  selector: 'gg-shell',
  imports: [RouterOutlet, RouterLink, Icon, Avatar, SubscriptionBanner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .assistant-egg { position: relative; display: flex; flex: none; align-items: center; justify-content: center; width: 62px; height: 76px; margin-bottom: 1px; padding-top: 7px; background: var(--color-deep); color: #fff; box-shadow: 0 0 0 6px #fff, var(--shadow-fab); }
    a:hover > .assistant-egg { background: var(--color-action-hover); }
    .assistant-egg::after { content: ''; position: absolute; inset: 0; border: 2px solid #13a06f; border-radius: inherit; animation: call 3s ease-out infinite; }
    @keyframes call { 0%, 55% { transform: scale(1); opacity: 0; } 60% { opacity: 0.8; } 100% { transform: scale(1.42); opacity: 0; } }
  `,
  template: `
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">{{ tr('pages.shell.skip') }}</a>
    <div class="lg:flex">
      <!-- Grand écran : colonne de navigation -->
      <nav class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 border-e border-line bg-white p-3 lg:flex" [attr.aria-label]="tr('pages.shell.nav')">
        <div class="mb-4 flex items-center gap-3 px-2 pt-2">
          <img src="brand/mark-deep.png" width="219" height="240" alt="" class="h-10 w-auto shrink-0" />
          <div class="min-w-0"><p class="truncate font-display text-[16px] font-bold">{{ session.farm()?.name }}</p><p class="text-[13px] text-detail">Ngunu gui</p></div>
        </div>
        @for (t of tabs; track t.path) {
          <a [routerLink]="t.path" [attr.aria-current]="active() === t.path ? 'page' : null"
            class="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-[15px] text-text hover:bg-tile-2"
            [class.!bg-brand-tint]="active() === t.path" [class.!text-brand-text]="active() === t.path" [class.font-semibold]="active() === t.path">
            <gg-icon [name]="t.icon" [size]="22" />{{ t.label }}
          </a>
        }
        <a routerLink="/assistant" class="btn btn-primary mt-4 !min-h-12 !text-[15px]"><gg-icon name="speak" [size]="22" />{{ tr('common.title') }}</a>
        @if (pwa.canInstall()) {
          <button type="button" class="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium text-brand-text hover:bg-brand-tint" (click)="pwa.prompt()">
            <gg-icon name="download" [size]="22" />{{ tr('common.installApp') }}
          </button>
        }
        <a routerLink="/plus" class="mt-auto flex items-center gap-3 rounded-2xl p-2 hover:bg-tile-2">
          <gg-avatar [name]="session.me()?.user?.fullName ?? '?'" [size]="38" />
          <div class="min-w-0"><p class="truncate text-[15px] font-medium">{{ session.me()?.user?.fullName }}</p><p class="text-[13px] text-detail">{{ roleLabel() }}</p></div>
        </a>
      </nav>

      <main id="main" class="min-h-dvh flex-1" [class.pb-[128px]]="chrome() && !banner()" [class.pb-[220px]]="chrome() && banner()" [class.no-chrome]="!chrome()" tabindex="-1">
        @if (chrome()) { <gg-subscription-banner /> }
        <router-outlet />
      </main>
    </div>

    @if (chrome()) {
      @if (banner()) {
        <div class="fixed inset-x-3 z-20 mx-auto flex max-w-[536px] items-center gap-3 rounded-[22px] border border-line bg-white/95 p-3 pe-2 shadow-[0_8px_24px_rgb(31_32_36/0.08)] backdrop-blur lg:hidden"
          style="bottom: calc(136px + env(safe-area-inset-bottom))" role="region" [attr.aria-label]="tr('common.installApp')">
          <img src="icons/icon-192.png" width="44" height="44" alt="" class="size-11 shrink-0 rounded-xl" />
          <div class="min-w-0 flex-1">
            <p class="text-[14px] font-semibold">{{ tr('pages.shell.installTitle') }}</p>
            <p class="text-[12px] leading-4 text-detail">{{ tr('common.homeScreenHint') }}</p>
          </div>
          <button type="button" class="btn btn-primary !min-h-10 !w-auto shrink-0 !rounded-xl !px-4 !text-[14px]" (click)="pwa.prompt()">{{ tr('pages.shell.install') }}</button>
          <button type="button" class="flex size-9 shrink-0 items-center justify-center rounded-full text-detail hover:bg-tile" [attr.aria-label]="tr('pages.shell.later')" (click)="pwa.dismiss()"><gg-icon name="close" [size]="18" /></button>
        </div>
      }
      <nav class="fixed inset-x-0 bottom-0 z-30 rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-bar)] lg:hidden" [attr.aria-label]="tr('pages.shell.nav')">
        <ul class="mx-auto grid h-[84px] max-w-[560px] grid-cols-5 px-2">
          @for (t of tabs; track t.path; let i = $index) {
            @if (i === 2) {
              <li>
                <a routerLink="/assistant" class="flex h-[84px] flex-col items-center justify-end gap-1 pb-[17px] text-[12px] font-bold leading-4 text-brand-text no-underline">
                  <span class="assistant-egg egg-shape"><gg-icon name="speak" [size]="32" [stroke]="1.9" /></span>{{ tr('common.title') }}
                </a>
              </li>
            }
            <li>
              <a [routerLink]="t.path" [attr.aria-current]="active() === t.path ? 'page' : null"
                class="flex h-[84px] flex-col items-center justify-end gap-1 pb-[17px] text-[12px] leading-4 no-underline"
                [class.text-action]="active() === t.path" [class.font-bold]="active() === t.path" [class.text-text]="active() !== t.path" [class.font-semibold]="active() !== t.path">
                <gg-icon [name]="t.icon" [size]="24" [stroke]="active() === t.path ? 2.3 : 1.9" />{{ t.label }}
              </a>
            </li>
          }
        </ul>
      </nav>
    }
  `,
})
export class Shell {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly pwa = inject(PwaInstall);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly tabs = tabs();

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
    const tab = this.tabs.find((t) => t.prefixes.some((p) => path === p || path.startsWith(p + '/')));
    return tab?.path ?? '/';
  });

  /** Proposée à l'accueil seulement : ailleurs, elle couvrirait les boutons du bas. Le menu la garde à portée. */
  protected readonly banner = computed(() => this.pwa.showBanner() && this.url().split(/[?#]/)[0] === '/');

  /** Les écrans de saisie masquent la barre du bas (data: { chrome: false }). */
  protected readonly chrome = computed(() => {
    this.url();
    let r = this.route.snapshot;
    while (r.firstChild) r = r.firstChild;
    return r.data['chrome'] !== false;
  });

  protected readonly roleLabel = computed(() => ({ ADMIN: tr('common.admin'), MANAGER: tr('common.manager'), VIEWER: tr('common.readOnly') })[this.session.role() ?? 'VIEWER']);
}
