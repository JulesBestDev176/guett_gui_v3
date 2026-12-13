import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../../core/auth/session';
import { Icon, PageHeader, type IconName } from '../../../shared/ui';

@Component({
  selector: 'gg-more',
  imports: [RouterLink, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Plus" [main]="true" />
    <div class="page">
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
      <button class="btn btn-outline mt-8 w-full" (click)="session.logout()"><gg-icon name="logout" [size]="20" />Se déconnecter</button>
    </div>
  `,
})
export class MorePage {
  protected readonly session = inject(Session);
  protected readonly groups: Array<{ title: string; links: Array<{ path: string; label: string; sub: string; icon: IconName }> }> = [
    { title: 'Vendre', links: [
      { path: '/ventes', label: 'Ventes et commandes', sub: 'Réservations, livraisons, paiements', icon: 'calendar' },
      { path: '/ventes/disponibilites', label: 'Disponibilités', sub: 'Ce que je peux vendre cette semaine', icon: 'share' },
      { path: '/clients', label: 'Clients', sub: 'Contacts et soldes', icon: 'users' },
      { path: '/ventes/prix', label: 'Prix', sub: 'Par race et par âge', icon: 'money' },
    ] },
    { title: 'Gérer', links: [
      { path: '/argent', label: 'Argent', sub: 'Encaissé, dépensé, à encaisser', icon: 'cash' },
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
