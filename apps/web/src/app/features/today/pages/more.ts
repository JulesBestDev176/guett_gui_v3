import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Outbox } from '../../../core/offline/outbox';
import { Session } from '../../../core/auth/session';
import { PwaInstall } from '../../../core/pwa/install';
import { Icon, PageHeader, initials, type IconName } from '../../../shared/ui';

@Component({
  selector: 'gg-more',
  imports: [RouterLink, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Menu" />
    <div class="page">
      <a routerLink="/compte" class="flex items-center gap-[15px] rounded-[26px] bg-deep p-[18px] text-white no-underline hover:bg-action-hover">
        <span class="flex size-[58px] shrink-0 items-center justify-center rounded-full bg-white text-[19px] font-bold text-deep" aria-hidden="true">{{ initials(session.me()?.user?.fullName ?? '?') }}</span>
        <span class="min-w-0 flex-1">
          <b class="block truncate text-[19px]">{{ session.me()?.user?.fullName }}</b>
          <span class="block truncate text-[14px] text-mint">{{ session.farm()?.name }}</span>
          <span class="mt-2 inline-block rounded-xl bg-mint px-[11px] py-[3px] text-[12.5px] font-bold text-deep">{{ session.me()?.role === 'ADMIN' ? 'Administrateur' : session.me()?.role === 'MANAGER' ? 'Gérant' : 'Lecture seule' }}</span>
        </span>
        <gg-icon name="chevron" [size]="20" />
      </a>
      @if (pwa.canInstall()) {
        <button type="button" class="card mt-3 flex w-full items-center gap-3 !border-brand-line !bg-brand-tint text-left" (click)="pwa.prompt()">
          <img src="icons/icon-192.png" width="44" height="44" alt="" class="size-11 rounded-xl" />
          <span class="min-w-0 flex-1"><b class="block text-[15px]">Installer l’application</b><span class="text-[13px] text-detail">{{ pwa.ios ? 'Sur l’écran d’accueil de l’iPhone' : 'Sur l’écran d’accueil, même sans réseau' }}</span></span>
          <gg-icon name="download" [size]="22" color="var(--color-brand-text)" />
        </button>
      }
      @for (g of groups(); track g.title) {
        <h2 class="section-title">{{ g.title }}</h2>
        <div class="card-flush">
          @for (l of g.links; track l.path) {
            <a [routerLink]="l.path" class="row">
              <span class="row-icon"><gg-icon [name]="l.icon" /></span>
              <span class="row-main"><span class="row-title block">{{ l.label }}</span><span class="row-sub block">{{ l.sub }}</span></span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
        </div>
      }
      <button class="btn btn-outline mt-6 !min-h-14 w-full !rounded-[18px] !text-[16px]" (click)="outbox.allowLogout() && session.logout()"><gg-icon name="logout" [size]="20" />Se déconnecter</button>
    </div>
  `,
})
export class MorePage {
  protected readonly initials = initials;
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
  protected readonly pwa = inject(PwaInstall);
  /** « Associés » est réservé à l'administrateur, comme sa page. */
  protected readonly groups = computed(() => this.allGroups.map((g) => ({ ...g, links: g.links.filter((l) => l.path !== '/parametres/membres' || this.session.role() === 'ADMIN') })));
  private readonly allGroups: Array<{ title: string; links: Array<{ path: string; label: string; sub: string; icon: IconName }> }> = [
    { title: 'L’équipe', links: [
      { path: '/parametres/membres', label: 'Associés', sub: 'Rôles et invitations', icon: 'users' },
      { path: '/parametres/abonnement', label: 'Abonnement', sub: 'Date de fin, places, paiement', icon: 'calendar' },
      { path: '/activite', label: 'Qui a fait quoi', sub: 'Toutes les saisies et corrections', icon: 'activity' },
    ] },
    { title: 'L’élevage', links: [
      { path: '/parametres/races', label: 'Races', sub: 'Jours de mirage et d’éclosion', icon: 'hen' },
      { path: '/parametres', label: 'Réglages', sub: 'Élevage, couveuses, bâtiments', icon: 'settings' },
      { path: '/synchronisation', label: 'Envoi des saisies', sub: 'Ce qui attend le réseau', icon: 'cloudOk' },
    ] },
  ];
}
