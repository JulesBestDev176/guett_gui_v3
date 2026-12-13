import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'gg-auth-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex min-h-dvh max-w-[440px] flex-col px-5 pb-10 pt-[max(40px,env(safe-area-inset-top))]">
      <div class="mb-8 flex justify-center">
        <img src="brand/mark.png" width="192" height="181" alt="Guett Gui" class="h-auto w-[88px]" fetchpriority="high" />
      </div>
      <h1 class="text-center text-[26px] font-semibold leading-tight">{{ title() }}</h1>
      @if (subtitle()) { <p class="mt-2 text-center text-[16px] text-text">{{ subtitle() }}</p> }
      <div class="mt-6 flex flex-1 flex-col"><ng-content /></div>
    </div>
  `,
})
export class AuthFrame {
  readonly title = input.required<string>();
  readonly subtitle = input('');
}
