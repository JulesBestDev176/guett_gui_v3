import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Art } from './core/art';
import { Page } from './core/page';
import { Session } from './core/session';
import { Icon } from './ui/icon';

@Component({
  selector: 'gm-root',
  imports: [RouterLink, RouterOutlet, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (market.ready()) { <router-outlet /> }
    @else if (market.failed()) { <div class="empty" role="alert"><img src="logo.png" alt="" width="56" /><h1 style="font-size:36px">{{ t('errors.title') }}</h1><p class="muted">{{ t('errors.offline') }}</p><button type="button" class="btn" (click)="market.load()">{{ t('common.retry') }}</button></div> }
    <div role="status">@if (toast.notice(); as n) { <div class="toast"><span>{{ n.text }}</span>@if (n.link) { <a class="btn mini" [routerLink]="n.link.path" (click)="toast.hide()">{{ n.link.label }}</a> }<button type="button" class="round" style="background:transparent;color:#fff" [attr.aria-label]="t('common.close')" (click)="toast.hide()"><gm-icon name="close" /></button></div> }</div>`,
})
export class App extends Page {
  constructor() {
    super();
    void this.market.load();
    void inject(Art).load();
    void inject(Session).restore();
  }
}
