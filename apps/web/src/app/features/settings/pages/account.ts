import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Outbox } from '../../../core/offline/outbox';
import { Format } from '../../../core/format/format';
import { Session } from '../../../core/auth/session';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { LANGUAGE_NAMES, language } from '../../../core/i18n/language';
import { Avatar, Icon, LanguageButton, PageHeader } from '../../../shared/ui';

@Component({
  selector: 'gg-account',
  imports: [Avatar, Icon, LanguageButton, PageHeader, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.account.title')" />
    <div class="page">
      @if (session.me(); as me) {
        <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
          <gg-avatar [name]="me.user.fullName" [size]="56" />
          <span class="min-w-0"><b class="block truncate text-[19px]">{{ me.user.fullName }}</b><span class="block text-[14px] text-mint">{{ 'role' | label: me.role }}, {{ me.farm.name }}</span></span>
        </section>
        <div class="card-flush mt-3.5">
          <div class="row"><span class="tile"><gg-icon name="phone" [size]="21" /></span><span class="row-main"><span class="row-sub block">{{ tr('pages.account.phone') }}</span><span class="row-title block">{{ (me.user.phone && fmt.ltr(me.user.phone)) ?? tr('pages.account.notSet') }}</span></span></div>
          <div class="row"><span class="tile"><gg-icon name="send" [size]="21" /></span><span class="row-main"><span class="row-sub block">{{ tr('pages.account.email') }}</span><span class="row-title block break-all">{{ me.user.email ?? tr('pages.account.notSet') }}</span></span></div>
          <div class="row"><span class="tile"><gg-icon name="speak" [size]="21" /></span><span class="row-main"><span class="row-sub block">{{ tr('pages.account.language') }}</span><span class="row-title block">{{ languageName }}</span></span><gg-language /></div>
        </div>
      }
      <button class="btn btn-danger mt-5 w-full" (click)="outbox.allowLogout() && session.logout()"><gg-icon name="logout" [size]="20" />{{ tr('common.signOut') }}</button>
    </div>
  `,
})
export class AccountPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly languageName = LANGUAGE_NAMES[language];
  protected readonly session = inject(Session);
  protected readonly outbox = inject(Outbox);
}
