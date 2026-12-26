import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../../core/auth/session';
import { environment } from '../../../../environments/environment';
import { Api } from '../../../core/api/api';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, type IconName } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-settings',
  imports: [RouterLink, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.settings.settings')" />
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
          <p class="font-semibold">{{ tr('pages.settings.demo') }}</p>
          <p class="hint mt-1">{{ tr('pages.settings.demoHint') }}</p>
          <button class="btn btn-danger mt-3 w-full" (click)="reset()">{{ tr('pages.settings.demoReset') }}</button>
        </div>
      }
    </div>
  `,
})
export class SettingsPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly qc = inject(QueryClient);
  private readonly toasts = inject(Toasts);
  protected readonly demo = environment.mockApi;
  protected readonly links: Array<{ path: string; label: string; sub: string; icon: IconName; admin?: boolean }> = [
    { path: '/parametres/elevage', label: tr('common.farm'), sub: tr('pages.settings.farmHint'), icon: 'house', admin: true },
    { path: '/parametres/membres', label: tr('common.members'), sub: tr('pages.settings.membersHint'), icon: 'users', admin: true },
    { path: '/parametres/abonnement', label: tr('common.subscription'), sub: tr('common.subscriptionHint'), icon: 'calendar' },
    { path: '/parametres/races', label: tr('common.breeds'), sub: tr('pages.settings.breedsHint'), icon: 'hen' },
    { path: '/parametres/couveuses', label: tr('common.incubators'), sub: tr('pages.settings.incubatorsHint'), icon: 'incubator' },
    { path: '/parametres/batiments', label: tr('common.housings'), sub: tr('pages.settings.housingsHint'), icon: 'house' },
    { path: '/ventes/prix', label: tr('common.prices'), sub: tr('pages.settings.pricesHint'), icon: 'money' },
  ];

  async reset() {
    if (!confirm(tr('pages.settings.demoConfirm'))) return;
    await this.api.post('/demo/reset');
    await this.session.reload();
    void this.qc.invalidateQueries();
    this.toasts.show(tr('pages.settings.demoDone'));
  }
}
