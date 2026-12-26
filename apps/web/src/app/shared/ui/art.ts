import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Dessins en couleur livrés dans `public/art`. */
export type ArtName = 'hens' | 'hen' | 'eggs' | 'egg' | 'egg-brown' | 'incubator' | 'chicks' | 'chick' | 'candling' | 'turning' | 'feed' | 'cash' | 'safe' | 'chart' | 'truck';

/** Dessin décoratif : le texte voisin dit déjà ce que c'est, il est donc ignoré par les lecteurs d'écran. */
@Component({
  selector: 'gg-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<img [src]="'art/' + name() + '.svg'" alt="" draggable="false" class="block w-auto max-w-none" [style.height.px]="size()" />`,
})
export class Art {
  readonly name = input.required<ArtName>();
  readonly size = input(32);
}
