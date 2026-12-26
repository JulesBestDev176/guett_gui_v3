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
        <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
          <gg-avatar [name]="me.user.fullName" [size]="56" />
          <span class="min-w-0"><b class="block truncate text-[19px]">{{ me.user.fullName }}</b><span class="block text-[14px] text-mint">{{ 'role' | label: me.role }}, {{ me.farm.name }}</span></span>
        </section>
        <div class="card-flush mt-3.5">
          <div class="row"><span class="tile"><gg-icon name="phone" [size]="21" /></span><span class="row-main"><span class="row-sub block">Téléphone</span><span class="row-title block">{{ me.user.phone ?? 'Non renseigné' }}</span></span></div>
          <div class="row"><span class="tile"><gg-icon name="send" [size]="21" /></span><span class="row-main"><span class="row-sub block">E-mail</span><span class="row-title block break-all">{{ me.user.email ?? 'Non renseigné' }}</span></span></div>
          <div class="row"><span class="tile"><gg-icon name="speak" [size]="21" /></span><span class="row-main"><span class="row-sub block">Langue</span><span class="row-title block">Français</span></span></div>
        </div>
      }
      <button class="btn btn-danger mt-5 w-full" (click)="outbox.allowLogout() && session.logout()"><gg-icon name="logout" [size]="20" />Se déconnecter</button>
    </div>
  `,
})
export class AccountPage {
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
}
