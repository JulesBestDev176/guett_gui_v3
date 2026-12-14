import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { PwaInstall } from '../../../core/pwa/install';
import { Icon } from '../../../shared/ui';

/** Cadre des écrans d'accès : coq centré sans tuile, titre et texte centrés, installation proposée en bas. */
@Component({
  selector: 'gg-auth-frame',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex min-h-dvh max-w-[440px] flex-col bg-white px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(48px,env(safe-area-inset-top))]">
      <div class="mb-6 flex justify-center">
        <img src="brand/mark.png" width="219" height="240" alt="Guett Gui" class="h-auto w-[84px]" fetchpriority="high" />
      </div>
      <h1 class="text-center text-[30px] font-extrabold leading-tight">{{ title() }}</h1>
      @if (subtitle()) { <p class="mt-2 text-center text-[16px] text-text">{{ subtitle() }}</p> }
      <div class="mt-7 flex flex-1 flex-col"><ng-content /></div>
      @if (pwa.canInstall()) {
        <button type="button" class="btn btn-soft mt-6 w-full" (click)="pwa.prompt()"><gg-icon name="download" [size]="20" />Installer l’application</button>
      }
    </div>
  `,
})
export class AuthFrame {
  protected readonly pwa = inject(PwaInstall);
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
