import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Outbox } from '../../../core/offline/outbox';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Avatar, Icon, PageHeader } from '../../../shared/ui';

@Component({
  selector: 'gg-account',
  imports: [Avatar, Icon, PageHeader, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Mon compte" />
    <div class="page">
      @if (session.me(); as me) {
        <div class="card flex items-center gap-4">
          <gg-avatar [name]="me.user.fullName" [size]="56" />
          <div><p class="text-[18px] font-semibold">{{ me.user.fullName }}</p><p class="text-text">{{ 'role' | label: me.role }} · {{ me.farm.name }}</p></div>
        </div>
        <div class="card mt-3"><dl class="dl"><dt>Téléphone</dt><dd>{{ me.user.phone ?? '—' }}</dd><dt>E-mail</dt><dd>{{ me.user.email ?? '—' }}</dd><dt>Langue</dt><dd>Français</dd></dl></div>
      }
      <button class="btn btn-outline mt-6 w-full" (click)="outbox.allowLogout() && session.logout()"><gg-icon name="logout" [size]="20" />Se déconnecter</button>
    </div>
  `,
})
export class AccountPage {
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
}
