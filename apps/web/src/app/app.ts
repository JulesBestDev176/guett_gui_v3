import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaUpdate } from './core/pwa/update';
import { ToastHost } from './shared/ui';

@Component({
  selector: 'gg-root',
  imports: [RouterOutlet, ToastHost],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet /><gg-toast-host />`,
})
export class App {
  constructor() {
    inject(PwaUpdate).init();
  }
}
