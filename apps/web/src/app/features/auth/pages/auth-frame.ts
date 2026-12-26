import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PwaInstall } from '../../../core/pwa/install';
import { Icon, LanguageButton } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

/** Cadre des écrans d'accès. `centered` : la connexion et les écrans courts, au milieu du téléphone sous le coq. */
@Component({
  selector: 'gg-auth-frame',
  imports: [Icon, LanguageButton, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto flex min-h-dvh max-w-[440px] flex-col px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(34px,env(safe-area-inset-top))]">
      <div class="mb-3 flex items-center justify-between">
      @if (backTo()) {
        <a [routerLink]="backTo()" class="flex size-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint" [attr.aria-label]="tr('common.back')"><gg-icon name="back" [size]="21" [stroke]="2.1" /></a>
      }
        <gg-language class="ms-auto" />
      </div>
      <div class="flex flex-1 animate-page flex-col" [class.justify-center]="centered()">
        @if (centered()) {
          <img src="brand/mark-deep.png" width="66" height="72" alt="" class="mx-auto h-[72px] w-[66px]" fetchpriority="high" />
          <h1 class="mt-4 text-center text-[26px] font-bold leading-tight">{{ title() }}</h1>
          @if (subtitle()) { <p class="mx-auto mt-1.5 max-w-[310px] text-balance text-center text-[15.5px] text-text">{{ subtitle() }}</p> }
        } @else {
          <p class="flex items-center gap-2.5 text-[20px] font-bold tracking-[-0.01em] text-deep"><img src="brand/mark-deep.png" width="30" height="33" alt="" class="h-[33px] w-[30px]" /><span>Ngunu <span class="text-[#0e8259]">gui</span></span></p>
          <h1 class="mt-6 text-[25px] font-bold leading-tight">{{ title() }}</h1>
          @if (subtitle()) { <p class="mt-1 text-text">{{ subtitle() }}</p> }
        }
        <div class="mt-6 flex flex-col"><ng-content /></div>
      </div>
      <div class="pt-6 text-center text-[15px] text-text"><ng-content select="[footer]" /></div>
      @if (pwa.canInstall()) {
        <button type="button" class="btn btn-ghost mt-1 w-full" (click)="pwa.prompt()"><gg-icon name="download" [size]="20" />{{ tr('common.installApp') }}</button>
      }
    </div>
  `,
})
export class AuthFrame {
  protected readonly tr = tr;
  protected readonly pwa = inject(PwaInstall);
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly centered = input(false);
  readonly backTo = input<string | null>(null);
}
