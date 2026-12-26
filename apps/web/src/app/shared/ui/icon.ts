import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICONS, type IconName } from './icons';

/**
 * Pictogrammes métier dessinés pour Ngunu gui (plateau d'œufs, volaille, poussins), utilisés en masque :
 * ils prennent la couleur du texte comme les autres. En dessous de 20 px, le trait simple reste plus lisible.
 */
const ARTWORK: Partial<Record<IconName, string>> = {
  egg: 'icons/gg/egg.png',
  hen: 'icons/gg/hen.png',
  chick: 'icons/gg/chick.png',
};

/** Pictogrammes qui montrent une direction de lecture. */
const POINTING: IconName[] = ['back', 'chevron', 'send', 'logout', 'truck'];

/**
 * Pictogramme à trait. `badge` ajoute la pastille « + » verte ou « − » rouge
 * (convention de la maquette : ajouter / retirer ou perdre).
 */
@Component({
  selector: 'gg-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-flex shrink-0', '[class.flip]': 'pointing()', '[attr.aria-hidden]': 'label() ? null : "true"', '[attr.role]': 'label() ? "img" : null', '[attr.aria-label]': 'label()' },
  template: `
    @if (artwork(); as src) {
      <span class="gg-art" [style.width.px]="size()" [style.height.px]="size()" [style.background]="color()" [style.--gg-art]="'url(' + src + ')'" aria-hidden="true"></span>
    } @else {
      <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" [attr.stroke]="color()"
        [attr.stroke-width]="stroke()" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path [attr.d]="d()" />
      </svg>
    }
    @if (badge(); as b) {
      <span class="absolute flex items-center justify-center rounded-full border-[2.5px] border-white"
        [style.width.px]="badgeSize()" [style.height.px]="badgeSize()" [style.inset-inline-end.px]="-badgeSize() / 3" [style.bottom.px]="-badgeSize() / 4"
        [style.background]="b === 'plus' || b === 'ok' ? 'var(--color-good)' : b === 'warn' ? 'var(--color-soon)' : 'var(--color-bad)'">
        <svg [attr.width]="badgeSize() * 0.66" [attr.height]="badgeSize() * 0.66" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path [attr.d]="badgePath()" />
        </svg>
      </span>
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(24);
  readonly color = input('currentColor');
  readonly stroke = input(1.75);
  readonly badge = input<'plus' | 'minus' | 'ok' | 'warn' | 'bad' | null>(null);
  readonly label = input<string | null>(null);

  /** Se retourne quand l'écran se lit de droite à gauche. */
  protected readonly pointing = computed(() => POINTING.includes(this.name()));
  protected readonly d = computed(() => ICONS[this.name()]);
  protected readonly artwork = computed(() => (this.size() >= 32 ? (ARTWORK[this.name()] ?? null) : null));
  protected readonly badgeSize = computed(() => Math.round(this.size() * 0.6));
  protected readonly badgePath = computed(() => {
    switch (this.badge()) {
      case 'plus':
        return ICONS.plus;
      case 'minus':
        return ICONS.minus;
      case 'ok':
        return ICONS.check;
      case 'warn':
        return ICONS.clock;
      default:
        return ICONS.close;
    }
  });
}
