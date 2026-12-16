import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Bascule de l'onglet « Production » : les quatre rubriques à un toucher l'une de l'autre. */
@Component({
  selector: 'gg-production-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav class="seg seg-scroll mb-4" aria-label="Production">
      @for (l of links; track l.path) {
        <a [routerLink]="l.path" routerLinkActive #rla="routerLinkActive" [attr.aria-current]="rla.isActive ? 'page' : null"
          class="focus-visible:outline-2">{{ l.label }}</a>
      }
    </nav>
  `,
})
export class ProductionNav {
  protected readonly links = [
    { path: '/oeufs', label: 'Œufs' },
    { path: '/couveuses', label: 'Couveuses' },
    { path: '/lots', label: 'Lots' },
    { path: '/reproducteurs', label: 'Reproducteurs' },
  ];
}
