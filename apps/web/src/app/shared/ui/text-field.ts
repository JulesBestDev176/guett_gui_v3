import { ChangeDetectionStrategy, Component, ElementRef, computed, input, model, output, signal, viewChild } from '@angular/core';
import { Icon } from './icon';
import type { IconName } from './icons';
import { tr } from '../../core/i18n/i18n';

let nextId = 0;

/** Champ avec pictogramme et libellé flottant ; un mot de passe a son bouton pour l'afficher. */
@Component({
  selector: 'gg-text-field',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div class="fieldbox" [class.bad]="!!error()">
      @if (icon(); as i) { <span class="tile"><gg-icon [name]="i" [size]="21" /></span> }
      <span class="fieldzone" [class.ms-2]="!icon()">
        <input #box [id]="fieldId()" [name]="fieldId()" placeholder=" " [type]="type() === 'password' && shown() ? 'text' : type()" [value]="value()" (input)="value.set(box.value)" (blur)="left.emit()"
          [attr.autocomplete]="autocomplete()" [attr.inputmode]="inputmode()" [attr.maxlength]="maxlength()" [required]="required()" [disabled]="disabled()"
          [attr.aria-invalid]="error() ? 'true' : null" [attr.aria-describedby]="error() ? fieldId() + '-error' : hint() ? fieldId() + '-hint' : null" />
        <label [attr.for]="fieldId()">{{ label() }}</label>
      </span>
      @if (type() === 'password') {
        <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-text hover:text-brand-text" [attr.aria-label]="toggleLabel()" (click)="shown.set(!shown())"><gg-icon [name]="shown() ? 'eyeOff' : 'eye'" [size]="21" /></button>
      } @else if (unit()) { <span class="shrink-0 pe-2.5 text-[14px] font-semibold text-text" aria-hidden="true">{{ unit() }}</span> }
    </div>
    @if (error()) { <p class="error-text" [id]="fieldId() + '-error'" role="alert">{{ error() }}</p> }
    @else if (hint()) { <p class="hint mt-1.5 px-1 !text-[13.5px]" [id]="fieldId() + '-hint'">{{ hint() }}</p> }
  `,
})
export class TextField {
  readonly value = model('');
  readonly label = input.required<string>();
  readonly icon = input<IconName | null>(null);
  readonly type = input<'text' | 'password' | 'email' | 'tel'>('text');
  readonly error = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly unit = input<string | null>(null);
  readonly autocomplete = input<string | null>('off');
  readonly inputmode = input<'text' | 'numeric' | 'decimal' | 'email' | 'tel' | null>(null);
  readonly maxlength = input<number | null>(null);
  readonly required = input(false);
  readonly disabled = input(false);
  readonly fieldId = input(`field-${++nextId}`);
  /** Nom du champ dans « Afficher … » quand il y a deux mots de passe. */
  readonly toggleName = input(tr('pages.textField.thePassword'));
  readonly left = output<void>();

  protected readonly shown = signal(false);
  protected readonly toggleLabel = computed(() => `${this.shown() ? tr('pages.textField.hide') : tr('pages.textField.show')} ${this.toggleName()}`);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  focus() {
    this.box().nativeElement.focus();
  }
}
