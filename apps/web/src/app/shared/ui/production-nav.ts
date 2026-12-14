import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Bascule de l'onglet « Production » : les quatre rubriques à un toucher l'une de l'autre. */
@Component({
  selector: 'gg-production-nav',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav class="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" aria-label="Production">
      @for (l of links; track l.path) {
        <a [routerLink]="l.path" routerLinkActive #rla="routerLinkActive" [attr.aria-current]="rla.isActive ? 'page' : null"
          class="chip !min-h-10 shrink-0 !px-3.5 !text-[14px]" [class.on]="rla.isActive">{{ l.label }}</a>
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
