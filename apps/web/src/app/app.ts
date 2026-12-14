import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaUpdate } from './core/pwa/update';
import { InstallHelp, ToastHost } from './shared/ui';

@Component({
  selector: 'gg-root',
  imports: [RouterOutlet, ToastHost, InstallHelp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><gg-toast-host /><gg-install-help />`,
})
export class App {
  constructor() {
    inject(PwaUpdate).init();
  }
}
