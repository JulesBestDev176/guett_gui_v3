import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader, StateView } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-forbidden',
  imports: [RouterLink, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.forbidden.forbidden')" />
    <div class="page"><gg-state [title]="tr('pages.forbidden.noAccess')" [message]="tr('pages.forbidden.noAccessHint')" icon="lock"><a routerLink="/" class="btn btn-outline mt-2">{{ tr('pages.forbidden.home') }}</a></gg-state></div>
  `,
})
export class ForbiddenPage {
  protected readonly tr = tr;
}

@Component({
  selector: 'gg-not-found',
  imports: [RouterLink, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.forbidden.notFound')" />
    <div class="page"><gg-state [title]="tr('pages.forbidden.notFoundTitle')" [message]="tr('pages.forbidden.notFoundHint')" icon="search"><a routerLink="/" class="btn btn-outline mt-2">{{ tr('pages.forbidden.home') }}</a></gg-state></div>
  `,
})
export class NotFoundPage {
  protected readonly tr = tr;
}
