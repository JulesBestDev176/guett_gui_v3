import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, input, model, viewChild } from '@angular/core';
import { Icon } from './icon';
import type { IconName } from './icons';

let nextId = 0;

export interface SelectOption {
  value: string;
  label: string;
}

/** Liste déroulante dans la même boîte que les champs texte. `placeholder` ajoute un premier choix vide. */
@Component({
  selector: 'gg-select-field',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div class="fieldbox">
      @if (icon(); as i) { <span class="tile"><gg-icon [name]="i" [size]="21" /></span> }
      <span class="fieldzone" [class.ml-2]="!icon()">
        <select #box [id]="fieldId()" [disabled]="disabled()" (change)="value.set(box.value)">
          @if (placeholder(); as p) { <option value="">{{ p }}</option> }
          @for (o of options(); track o.value) { <option [value]="o.value">{{ o.label }}</option> }
          <ng-content />
        </select>
        <label [attr.for]="fieldId()">{{ label() }}</label>
      </span>
      <gg-icon name="chevronDown" [size]="18" class="pointer-events-none mr-2" color="var(--color-dash)" />
    </div>
  `,
})
export class SelectField {
  readonly value = model<string>('');
  readonly label = input.required<string>();
  readonly options = input<readonly SelectOption[]>([]);
  readonly placeholder = input<string | null>(null);
  readonly icon = input<IconName | null>(null);
  readonly disabled = input(false);
  readonly fieldId = input(`select-${++nextId}`);
  private readonly box = viewChild.required<ElementRef<HTMLSelectElement>>('box');

  constructor() {
    // Les options peuvent arriver après la valeur : on resélectionne à chaque changement des deux.
    afterRenderEffect(() => {
      this.options();
      this.box().nativeElement.value = this.value();
    });
  }
}
