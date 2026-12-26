import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../../core/auth/session';
import { environment } from '../../../../environments/environment';
import { Api } from '../../../core/api/api';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, type IconName } from '../../../shared/ui';

@Component({
  selector: 'gg-settings',
  imports: [RouterLink, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Paramètres" />
    <div class="page">
      <div class="card-flush">
        @for (l of links; track l.path) {
          @if (!l.admin || session.isAdmin()) {
            <a [routerLink]="l.path" class="row">
              <span class="tile"><gg-icon [name]="l.icon" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ l.label }}</span><span class="row-sub block">{{ l.sub }}</span></span>
              <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
            </a>
          }
        }
      </div>
      @if (demo && session.isAdmin()) {
        <div class="card mt-6">
          <p class="font-semibold">Mode démo</p>
          <p class="hint mt-1">Les données sont sur ce téléphone. Vous pouvez repartir des données d’exemple.</p>
          <button class="btn btn-danger mt-3 w-full" (click)="reset()">Remettre les données d’exemple</button>
        </div>
      }
    </div>
  `,
})
export class SettingsPage {
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly qc = inject(QueryClient);
  private readonly toasts = inject(Toasts);
  protected readonly demo = environment.mockApi;
  protected readonly links: Array<{ path: string; label: string; sub: string; icon: IconName; admin?: boolean }> = [
    { path: '/parametres/elevage', label: 'Élevage', sub: 'Nom, pays, devise, durée des lots d’œufs', icon: 'house', admin: true },
    { path: '/parametres/membres', label: 'Associés', sub: 'Inviter, rôles, accès', icon: 'users', admin: true },
    { path: '/parametres/abonnement', label: 'Abonnement', sub: 'Date de fin, places, paiement', icon: 'calendar' },
    { path: '/parametres/races', label: 'Races', sub: 'Calendrier de couvaison par race', icon: 'hen' },
    { path: '/parametres/couveuses', label: 'Couveuses', sub: 'Capacité, type, retournements', icon: 'incubator' },
    { path: '/parametres/batiments', label: 'Bâtiments', sub: 'Poussinières et capacité', icon: 'house' },
    { path: '/ventes/prix', label: 'Prix', sub: 'Par race et par âge', icon: 'money' },
  ];

  async reset() {
    if (!confirm('Toutes les saisies de démonstration seront remplacées. Continuer ?')) return;
    await this.api.post('/demo/reset');
    await this.session.reload();
    void this.qc.invalidateQueries();
    this.toasts.show('Données d’exemple remises');
  }
}
