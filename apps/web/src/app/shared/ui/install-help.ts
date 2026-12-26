import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PwaInstall } from '../../core/pwa/install';
import { Icon } from './icon';
import { Sheet } from './sheet';
import { tr } from '../../core/i18n/i18n';

/** Marche à suivre pour installer sur iPhone / iPad (Safari n'a pas de boîte d'installation). Monté une fois, à la racine. */
@Component({
  selector: 'gg-install-help',
  imports: [Icon, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-sheet [(open)]="pwa.iosHelp" [title]="tr('pages.installHelp.title')">
      <div class="flex items-center gap-3 rounded-card bg-brand-tint p-3">
        <img src="icons/icon-192.png" width="48" height="48" alt="" class="size-12 rounded-xl" />
        <p class="text-[14px] text-text">{{ tr('pages.installHelp.intro') }}</p>
      </div>
      <ol class="mt-4 flex flex-col gap-3 text-[15px]">
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">1</span><span class="flex-1">{{ tr('pages.installHelp.tap') }} <b>{{ tr('pages.installHelp.share') }}</b> {{ tr('pages.installHelp.safariBottom') }}</span><gg-icon name="share" [size]="24" color="var(--color-brand-text)" /></li>
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">2</span><span class="flex-1">{{ tr('pages.installHelp.choose') }} <b>{{ tr('pages.installHelp.addToHome') }}</b></span><gg-icon name="addSquare" [size]="24" color="var(--color-brand-text)" /></li>
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">3</span><span class="flex-1">{{ tr('pages.installHelp.tap') }} <b>{{ tr('common.add') }}</b> {{ tr('pages.installHelp.topCorner') }}</span><gg-icon name="check" [size]="24" color="var(--color-brand-text)" /></li>
      </ol>
      <p class="mt-4 text-[13px] text-detail">{{ tr('pages.installHelp.chromeHint') }}</p>
      <button type="button" class="btn btn-primary mt-5" (click)="pwa.iosHelp.set(false)">{{ tr('pages.installHelp.understood') }}</button>
    </gg-sheet>
  `,
})
export class InstallHelp {
  protected readonly tr = tr;
  protected readonly pwa = inject(PwaInstall);
}
