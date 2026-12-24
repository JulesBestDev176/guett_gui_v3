import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Outbox } from '../../../core/offline/outbox';
import { Session } from '../../../core/auth/session';
import { PwaInstall } from '../../../core/pwa/install';
import { Avatar, Icon, PageHeader, type IconName } from '../../../shared/ui';

@Component({
  selector: 'gg-more',
  imports: [RouterLink, Avatar, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Menu" [main]="true" />
    <div class="page">
      <a routerLink="/compte" class="card flex items-center gap-4 no-underline !py-5">
        <gg-avatar [name]="session.me()?.user?.fullName ?? '?'" [size]="56" />
        <span class="min-w-0 flex-1">
          <b class="block truncate font-display text-[18px]">{{ session.me()?.user?.fullName }}</b>
          <span class="mt-0.5 block text-[14px] text-detail">{{ session.farm()?.name }}</span>
          <span class="badge badge-brand mt-2 !text-[11px]">{{ session.me()?.role === 'ADMIN' ? 'Administrateur' : session.me()?.role === 'MANAGER' ? 'Gérant' : 'Lecture seule' }}</span>
        </span>
        <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
      </a>
      @if (pwa.canInstall()) {
        <button type="button" class="card mt-3 flex w-full items-center gap-3 !border-brand-line !bg-brand-tint text-left" (click)="pwa.prompt()">
          <img src="icons/icon-192.png" width="44" height="44" alt="" class="size-11 rounded-xl" />
          <span class="min-w-0 flex-1"><b class="block text-[15px]">Installer l’application</b><span class="text-[13px] text-detail">{{ pwa.ios ? 'Sur l’écran d’accueil de l’iPhone' : 'Sur l’écran d’accueil, même sans réseau' }}</span></span>
          <gg-icon name="download" [size]="22" color="var(--color-brand-text)" />
        </button>
      }
      @for (g of groups; track g.title) {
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
      <button class="btn btn-outline mt-8 w-full" (click)="outbox.allowLogout() && session.logout()"><gg-icon name="logout" [size]="20" />Se déconnecter</button>
    </div>
  `,
})
export class MorePage {
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
  protected readonly pwa = inject(PwaInstall);
  protected readonly groups: Array<{ title: string; links: Array<{ path: string; label: string; sub: string; icon: IconName }> }> = [
    { title: 'Vendre', links: [
      { path: '/ventes', label: 'Ventes et commandes', sub: 'Réservations, livraisons, paiements', icon: 'calendar' },
      { path: '/ventes/disponibilites', label: 'Disponibilités', sub: 'Ce que je peux vendre cette semaine', icon: 'share' },
      { path: '/clients', label: 'Clients', sub: 'Contacts et soldes', icon: 'users' },
      { path: '/ventes/prix', label: 'Prix', sub: 'Par race et par âge', icon: 'money' },
    ] },
    { title: 'Gérer', links: [
      { path: '/argent', label: 'Finances', sub: 'Bénéfice, encaissé, dépensé', icon: 'wallet' },
      { path: '/stocks', label: 'Stocks', sub: 'Aliment, vaccins, médicaments', icon: 'box' },
      { path: '/sante', label: 'Santé', sub: 'Vaccins à faire et problèmes', icon: 'syringe' },
      { path: '/reproducteurs', label: 'Reproducteurs', sub: 'Groupes, coqs et poules', icon: 'hen' },
      { path: '/bilans', label: 'Bilans', sub: 'Fécondité, éclosion, mortalité', icon: 'chart' },
    ] },
    { title: 'Équipe', links: [
      { path: '/activite', label: 'Activité', sub: 'Qui a fait quoi', icon: 'activity' },
      { path: '/parametres', label: 'Paramètres', sub: 'Élevage, associés, races, couveuses', icon: 'settings' },
      { path: '/compte', label: 'Mon compte', sub: 'Nom, téléphone, mot de passe', icon: 'user' },
    ] },
  ];
}
