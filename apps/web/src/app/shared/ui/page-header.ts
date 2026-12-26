import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { Alert } from '@guettgui/contracts';
import { Api } from '../../core/api/api';
import { Session } from '../../core/auth/session';
import { Outbox } from '../../core/offline/outbox';
import { initials } from './bits';
import { Icon } from './icon';
import { tr } from '../../core/i18n/i18n';

/** Indicateur d'envoi : nuage coché (tout est envoyé), barré (hors ligne) ou compteur en attente. */
@Component({
  selector: 'gg-sync',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/synchronisation" class="relative flex size-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint" [attr.aria-label]="label()">
      <gg-icon [name]="!outbox.online() ? 'cloudOff' : outbox.pending().length ? 'cloud' : 'cloudOk'" [size]="22" [stroke]="1.9" />
      @if (outbox.pending().length) {
        <span class="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-canvas bg-deep px-0.5 text-[11px] font-bold leading-none text-white">{{ outbox.pending().length }}</span>
      }
    </a>
  `,
})
export class SyncIndicator {
  protected readonly outbox = inject(Outbox);
  protected readonly label = computed(() =>
    !this.outbox.online() ? tr('pages.pageHeader.offline') : this.outbox.pending().length ? tr('pages.pageHeader.pending', { pending: this.outbox.pending().length }) : tr('common.allSent'),
  );
}

@Component({
  selector: 'gg-bell',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/alertes" class="relative flex size-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint" [attr.aria-label]="tr('pages.pageHeader.alertsCount', { count: count() })">
      <gg-icon name="bell" [size]="22" [stroke]="1.9" />
      @if (count()) {
        <span class="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-canvas bg-deep px-0.5 text-[11px] font-bold leading-none text-white">{{ count() }}</span>
      }
    </a>
  `,
})
export class Bell {
  protected readonly tr = tr;
  private readonly api = inject(Api);
  private readonly q = injectQuery(() => ({ queryKey: ['alerts'], queryFn: () => this.api.get<Alert[]>('/alerts'), refetchInterval: 60_000 }));
  protected readonly count = computed(() => this.q.data()?.length ?? 0);
}

/** Initiales qui ouvrent le menu : associés, réglages, compte. */
@Component({
  selector: 'gg-menu-link',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<a routerLink="/plus" class="flex size-[46px] shrink-0 items-center justify-center rounded-full bg-deep text-[15px] font-bold text-white no-underline hover:bg-action-hover" [attr.aria-label]="tr('pages.pageHeader.menu')"><span aria-hidden="true">{{ initial() }}</span></a>`,
})
export class MenuLink {
  protected readonly tr = tr;
  private readonly session = inject(Session);
  protected readonly initial = computed(() => initials(this.session.me()?.user?.fullName ?? '?'));
}

/**
 * En-tête de page. `main` (onglets) : titre, envoi s'il y a quelque chose à dire, cloche et menu.
 * Sinon bouton retour et titre (pages de détail et de saisie).
 */
@Component({
  selector: 'gg-page-header',
  imports: [Icon, SyncIndicator, Bell, MenuLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', '[class]': 'main() ? "" : "sticky top-0 z-20 bg-[#eaf7ef]/90 backdrop-blur"' },
  template: `
    @if (main()) {
      <header class="relative z-10 mx-auto flex max-w-[560px] items-center gap-2.5 px-6 pt-[max(28px,env(safe-area-inset-top))]" [class.max-w-[960px]]="wide()">
        <div class="min-w-0 flex-1">
          @if (kicker()) { <p class="text-[14px] text-text first-letter:uppercase">{{ kicker() }}</p> }
          <h1 class="truncate text-[27px] font-bold leading-tight">{{ title() }}</h1>
        </div>
        @if (!outbox.online() || outbox.pending().length) { <gg-sync /> }
        <gg-bell /><gg-menu-link />
      </header>
    } @else {
      <header class="mx-auto flex max-w-[560px] items-center gap-3.5 px-6 pb-3 pt-[max(22px,env(safe-area-inset-top))]" [class.max-w-[960px]]="wide()">
        <button type="button" class="flex size-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint" [attr.aria-label]="tr('common.back')" (click)="back()">
          <gg-icon name="back" [size]="21" [stroke]="2.1" />
        </button>
        <div class="min-w-0 flex-1">
          <h1 class="line-clamp-2 text-[21px] font-bold leading-tight text-ink">{{ title() }}</h1>
          @if (kicker()) { <p class="truncate text-[13.5px] text-text">{{ kicker() }}</p> }
        </div>
        <ng-content />
        @if (!outbox.online() || outbox.pending().length) { <gg-sync /> }
      </header>
    }
  `,
})
export class PageHeader {
  protected readonly tr = tr;
  protected readonly outbox = inject(Outbox);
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
