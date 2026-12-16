import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface Option<T> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Choix exclusif court (2 à 4 options) : race, moyen de paiement… */
@Component({
  selector: 'gg-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" [class.seg-scroll]="scrollable()" role="radiogroup" [attr.aria-label]="label()">
      @for (o of options(); track o.value) {
        <button type="button" role="radio" [attr.aria-checked]="o.value === value()" [disabled]="o.disabled" (click)="value.set(o.value)">{{ o.label }}</button>
      }
    </div>
  `,
})
export class Segmented<T> {
  readonly options = input.required<Option<T>[]>();
  readonly value = model<T | null>(null);
  readonly label = input('');
  readonly scrollable = input(false);
}

/** Puces de choix : une seule (radio) ou plusieurs (`multiple`). */
@Component({
  selector: 'gg-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap gap-2" [attr.role]="multiple() ? 'group' : 'radiogroup'" [attr.aria-label]="label()">
      @for (o of options(); track o.value) {
        <button type="button" class="chip" [attr.role]="multiple() ? null : 'radio'" [attr.aria-checked]="multiple() ? null : isOn(o.value)"
          [attr.aria-pressed]="multiple() ? isOn(o.value) : null" [disabled]="o.disabled" (click)="toggle(o.value)">{{ o.label }}</button>
      }
    </div>
  `,
})
export class Chips<T> {
  readonly options = input.required<Option<T>[]>();
  readonly value = model<T | null>(null);
  readonly values = model<T[]>([]);
  readonly multiple = input(false);
  readonly label = input('');

  isOn(v: T) {
    return this.multiple() ? this.values().includes(v) : this.value() === v;
  }

  toggle(v: T) {
    if (this.multiple()) this.values.update((l) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]));
    else this.value.set(v);
  }
}
