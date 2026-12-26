import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  message: 'M12 4c-5 0-9 3.2-9 7.3 0 2.3 1.3 4.4 3.4 5.7L6 20.5l4-2c.7.1 1.3.2 2 .2 5 0 9-3.3 9-7.4S17 4 12 4z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  pin: 'M12 21s-7-6.5-7-11.5a7 7 0 0 1 14 0C19 14.5 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 12 10z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5',
  exit: 'M14 5H5v14h9M10 12h11M17 8l4 4-4 4',
  shield: 'M12 3l8 3v6c0 5-3.5 7.7-8 9-4.5-1.3-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  pause: 'M9 6v12M15 6v12',
  play: 'M8 5v14l11-7z',
  eye: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  people: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c0-3.600 2.900-5.500 6.500-5.500s6.500 1.900 6.500 5.500M15.500 5.300a3.500 3.500 0 0 1 0 6.400M18 14.800c2.200.700 3.500 2.500 3.500 5.200',
  tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
} as const;
export type IconName = keyof typeof ICONS;
const DIRECTIONAL: IconName[] = ['back', 'next', 'arrow', 'exit'];

@Component({
  selector: 'gm-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-flex;flex:none', '[class.flip]': 'turns()' },
  template: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" [attr.width]="size()" [attr.height]="size()"><path [attr.d]="path()" /></svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(20);
  protected readonly path = computed(() => ICONS[this.name()]);
  /** Une flèche change de côté avec le sens d'écriture. */
  protected readonly turns = computed(() => DIRECTIONAL.includes(this.name()));
}

/** Dessin animé, par son code. */
@Component({
  selector: 'gm-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<svg aria-hidden="true" [attr.class]="'art ' + kind()" [attr.style]="look()"><use [attr.href]="'#' + name()" width="100%" height="100%" /></svg>`,
})
export class ArtImage {
  readonly name = input.required<string>();
  readonly kind = input('');
  readonly look = input<string | null>(null);
}
