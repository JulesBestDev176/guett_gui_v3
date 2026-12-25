import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { Alert } from '@guettgui/contracts';
import { Api } from '../../core/api/api';
import { Session } from '../../core/auth/session';
import { Outbox } from '../../core/offline/outbox';
import { Icon } from './icon';

/** Indicateur d'envoi : nuage coché (tout est envoyé), barré (hors ligne) ou compteur en attente. */
@Component({
  selector: 'gg-sync',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/synchronisation" class="relative flex size-11 items-center justify-center rounded-full hover:bg-current/10" [attr.aria-label]="label()">
      <gg-icon [name]="!outbox.online() ? 'cloudOff' : outbox.pending().length ? 'cloud' : 'cloudOk'" [size]="24" />
      @if (outbox.pending().length) {
        <span class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-now px-1 text-[12px] font-bold text-ink">{{ outbox.pending().length }}</span>
      }
    </a>
  `,
})
export class SyncIndicator {
  protected readonly outbox = inject(Outbox);
  protected readonly label = computed(() =>
    !this.outbox.online() ? 'Hors ligne : vérifiez les saisies en attente dans Synchronisation' : this.outbox.pending().length ? `${this.outbox.pending().length} saisies en attente d’envoi` : 'Tout est envoyé',
  );
}

@Component({
  selector: 'gg-bell',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/alertes" class="relative flex size-11 items-center justify-center rounded-full hover:bg-current/10" [attr.aria-label]="'Alertes : ' + count()">
      <gg-icon name="bell" [size]="24" />
      @if (count()) {
        <span class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-now px-1 text-[12px] font-bold text-ink">{{ count() }}</span>
      }
    </a>
  `,
})
export class Bell {
  private readonly api = inject(Api);
  private readonly q = injectQuery(() => ({ queryKey: ['alerts'], queryFn: () => this.api.get<Alert[]>('/alerts'), refetchInterval: 60_000 }));
  protected readonly count = computed(() => this.q.data()?.length ?? 0);
}

/** Avatar jaune qui ouvre le menu : associés, réglages, compte. */
@Component({
  selector: 'gg-menu-link',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<a routerLink="/plus" class="flex size-12 items-center justify-center no-underline" aria-label="Menu et compte"><span class="flex size-10 items-center justify-center rounded-full bg-now text-[18px] font-bold text-ink" aria-hidden="true">{{ initial() }}</span></a>`,
})
export class MenuLink {
  private readonly session = inject(Session);
  protected readonly initial = computed(() => (this.session.firstName().charAt(0) || '?').toUpperCase());
}

/**
 * En-tête de page. `main` : bloc vert profond (onglets) avec titre 32 px, nuage, cloche et menu ;
 * ce qui est projeté dans `[hero]` y donne la réponse principale de l'onglet.
 * Sinon bouton retour 48 px + titre 24 px (pages de détail et de saisie).
 */
@Component({
  selector: 'gg-page-header',
  imports: [Icon, SyncIndicator, Bell, MenuLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[class]': 'main() ? "" : "sticky top-0 z-20 bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/80"' },
  template: `
    @if (main()) {
      <header class="relative mb-5 overflow-hidden rounded-b-[32px] bg-deep text-white">
        <img src="brand/mark.png" width="219" height="240" alt="" class="pointer-events-none absolute -right-8 top-8 h-[250px] w-auto opacity-[0.16]" />
        <div class="relative mx-auto max-w-[560px] px-4 pb-6 pt-[max(14px,env(safe-area-inset-top))]" [class.max-w-[960px]]="wide()">
          <div class="flex items-center gap-0.5">
            <div class="min-w-0 flex-1 pl-1">
              @if (kicker()) { <p class="text-[15px] text-[#cfe3d5] first-letter:uppercase">{{ kicker() }}</p> }
              <h1 class="text-[32px] font-bold leading-[1.1]">{{ title() }}</h1>
            </div>
            <gg-sync /><gg-bell /><gg-menu-link />
          </div>
          <ng-content select="[hero]" />
        </div>
      </header>
    } @else {
      <header class="mx-auto flex max-w-[560px] items-center gap-1 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3" [class.max-w-[960px]]="wide()">
        <button type="button" class="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-ink hover:bg-tile" aria-label="Retour" (click)="back()">
          <gg-icon name="back" [size]="24" [stroke]="2.4" />
        </button>
        <div class="min-w-0 flex-1 pl-2">
          @if (kicker()) { <p class="text-[14px] font-medium text-text">{{ kicker() }}</p> }
          <h1 class="truncate text-[24px] font-bold leading-tight text-ink">{{ title() }}</h1>
        </div>
        <ng-content />
        <gg-sync />
      </header>
    }
  `,
})
export class PageHeader {
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  readonly title = input.required<string>();
  readonly kicker = input<string | null>(null);
  readonly main = input(false);
  readonly wide = input(false);
  readonly backTo = input<string | null>(null);

  back() {
    if (this.backTo()) void this.router.navigateByUrl(this.backTo()!);
    else if (history.length > 1) this.location.back();
    else void this.router.navigateByUrl('/');
  }
}
