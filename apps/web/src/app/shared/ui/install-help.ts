import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PwaInstall } from '../../core/pwa/install';
import { Icon } from './icon';
import { Sheet } from './sheet';

/** Marche à suivre pour installer sur iPhone / iPad (Safari n'a pas de boîte d'installation). Monté une fois, à la racine. */
@Component({
  selector: 'gg-install-help',
  imports: [Icon, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-sheet [(open)]="pwa.iosHelp" title="Installer sur l’iPhone">
      <div class="flex items-center gap-3 rounded-card bg-brand-tint p-3">
        <img src="icons/icon-192.png" width="48" height="48" alt="" class="size-12 rounded-xl" />
        <p class="text-[14px] text-text">Guett Gui s’ouvrira comme une vraie application, en plein écran, même sans réseau.</p>
      </div>
      <ol class="mt-4 flex flex-col gap-3 text-[15px]">
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">1</span><span class="flex-1">Touchez <b>Partager</b> en bas de Safari</span><gg-icon name="share" [size]="24" color="var(--color-brand-text)" /></li>
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">2</span><span class="flex-1">Choisissez <b>Sur l’écran d’accueil</b></span><gg-icon name="addSquare" [size]="24" color="var(--color-brand-text)" /></li>
        <li class="flex items-center gap-3"><span class="tile !size-10 font-display font-bold">3</span><span class="flex-1">Touchez <b>Ajouter</b> en haut à droite</span><gg-icon name="check" [size]="24" color="var(--color-brand-text)" /></li>
      </ol>
      <p class="mt-4 text-[13px] text-detail">Sur Chrome pour iPhone, le bouton Partager est en haut à droite.</p>
      <button type="button" class="btn btn-primary mt-5" (click)="pwa.iosHelp.set(false)">J’ai compris</button>
    </gg-sheet>
  `,
})
export class InstallHelp {
  protected readonly pwa = inject(PwaInstall);
}
