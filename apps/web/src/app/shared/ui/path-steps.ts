import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Art, type ArtName } from './art';

export interface PathStep {
  label: string;
  value: string;
  art: ArtName;
}

/** Chemin d'œufs sous le décor : quatre étapes, le chiffre de chacune, celle qui est ouverte en vert sombre. */
@Component({
  selector: 'gg-path-steps',
  imports: [Art],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="path" role="group" [attr.aria-label]="label()">
      @for (s of steps(); track s.label; let i = $index) {
        <button type="button" [attr.aria-pressed]="i === step()" (click)="step.set(i)">
          <span class="shell-egg"><gg-art [name]="s.art" [size]="26" /></span>
          <b [class.!text-[15px]]="s.value.length > 6">{{ s.value }}</b><span>{{ s.label }}</span>
        </button>
      }
    </div>
  `,
})
export class PathSteps {
  readonly steps = input.required<PathStep[]>();
  readonly step = model(0);
  readonly label = input('');
}
