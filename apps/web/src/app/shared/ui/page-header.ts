import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import type { Alert } from '@guettgui/contracts';
import { Api } from '../../core/api/api';
import { Outbox } from '../../core/offline/outbox';
import { Icon } from './icon';

/** Indicateur d'envoi : nuage coché (tout est envoyé), barré (hors ligne) ou compteur en attente. */
@Component({
  selector: 'gg-sync',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/synchronisation" class="relative flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-tile" [attr.aria-label]="label()">
      <gg-icon [name]="!outbox.online() ? 'cloudOff' : outbox.pending().length ? 'cloud' : 'cloudOk'" [size]="24" />
      @if (outbox.pending().length) {
        <span class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-soon px-1 text-[11px] font-semibold text-white">{{ outbox.pending().length }}</span>
      } @else if (outbox.online()) {
        <span class="absolute right-1.5 top-2 size-2.5 rounded-full border-2 border-white bg-good"></span>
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
    <a routerLink="/alertes" class="relative flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-tile" [attr.aria-label]="'Alertes : ' + count()">
      <gg-icon name="bell" [size]="24" />
      @if (count()) {
        <span class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-action px-1 text-[11px] font-semibold text-white">{{ count() }}</span>
      }
    </a>
  `,
})
export class Bell {
  private readonly api = inject(Api);
  private readonly q = injectQuery(() => ({ queryKey: ['alerts'], queryFn: () => this.api.get<Alert[]>('/alerts'), refetchInterval: 60_000 }));
  protected readonly count = computed(() => this.q.data()?.length ?? 0);
}

/**
 * En-tête de page. `main` : titre 24 px + nuage + cloche (onglets principaux) ;
 * sinon bouton retour 48 px + titre 20 px + nuage (pages de détail et de saisie).
 */
@Component({
  selector: 'gg-page-header',
  imports: [Icon, SyncIndicator, Bell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sticky top-0 z-20 block bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/80' },
  template: `
    <header class="mx-auto flex max-w-[560px] items-center gap-1 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-2" [class.max-w-[960px]]="wide()">
      @if (!main()) {
        <button type="button" class="flex size-11 items-center justify-center rounded-full bg-white text-ink shadow-[0_0_0_1px_var(--color-line)] hover:bg-tile" aria-label="Retour" (click)="back()">
          <gg-icon name="back" [size]="24" [stroke]="2" />
        </button>
      }
      <div class="min-w-0 flex-1" [class.pl-2]="main()" [class.pl-1]="!main()">
        @if (kicker()) { <p class="text-[13px] font-medium text-detail">{{ kicker() }}</p> }
        <h1 class="truncate text-ink" [class.text-[30px]]="main()" [class.font-extrabold]="main()" [class.leading-tight]="main()" [class.text-[18px]]="!main()" [class.font-bold]="!main()">{{ title() }}</h1>
      </div>
      <ng-content />
      <gg-sync />
      @if (main()) { <gg-bell /> }
    </header>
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
