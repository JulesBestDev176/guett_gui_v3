import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { startGlobe, type GlobeMode } from './globe';

/** Le globe de points de l'assistant. Décoratif : ce qu'il dit est aussi écrit dessous. */
@Component({
  selector: 'gg-globe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'pointer-events-none relative block aspect-square', 'aria-hidden': 'true' },
  styles: `
    .glow { position: absolute; inset: 22%; border-radius: 50%; opacity: 0.4; background: radial-gradient(closest-side, rgb(255 206 110 / 0.5), rgb(147 227 171 / 0.2) 55%, rgb(147 227 171 / 0)); }
  `,
  template: `<span #glow class="glow"></span><canvas #canvas class="relative block size-full"></canvas>`,
})
export class Globe {
  readonly mode = input<GlobeMode>('rest');
  readonly speaking = input(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly glow = viewChild.required<ElementRef<HTMLElement>>('glow');

  constructor() {
    const destroyed = inject(DestroyRef);
    afterNextRender(() => {
      const globe = startGlobe(this.canvas().nativeElement, this.glow().nativeElement, this);
      destroyed.onDestroy(() => globe.stop());
    });
  }
}
