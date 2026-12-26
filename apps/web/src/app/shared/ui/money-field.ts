import { ChangeDetectionStrategy, Component, ElementRef, inject, input, model, viewChild } from '@angular/core';
import { Format } from '../../core/format/format';
import { tr } from '../../core/i18n/i18n';

let nextId = 0;

/**
 * Grand montant à saisir, dans la devise de l'élevage. `value` garde le texte tapé ;
 * la page le lit avec `Format.parseMoney`.
 */
@Component({
  selector: 'gg-money-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div class="rounded-[24px] bg-[#ddf3e5] px-4 pb-4 pt-3.5 text-center text-brand-text">
      <label [attr.for]="fieldId()" class="block text-[14px] font-semibold">{{ label() }}</label>
      <div class="mt-1 flex items-baseline justify-center gap-2">
        <input #box [id]="fieldId()" class="tnum w-[190px] min-w-0 rounded-none border-0 border-b-2 border-brand-text bg-transparent pb-0.5 text-center text-[40px] font-bold leading-tight tracking-[-0.03em] text-brand-text outline-none focus-visible:border-b-[3px]"
          [attr.inputmode]="fmt.currency().minorUnits ? 'decimal' : 'numeric'" autocomplete="off" [value]="value()" (input)="value.set(box.value)" (blur)="tidy()"
          [attr.aria-invalid]="value() && fmt.parseMoney(value()) === null ? 'true' : null" />
        <span class="text-[17px] font-bold" aria-hidden="true">{{ fmt.currency().displaySymbol }}</span>
      </div>
    </div>
    @if (value() && fmt.parseMoney(value()) === null) { <p class="error-text" role="alert">{{ tr('pages.moneyField.digits') }}</p> }
    @else if (hint()) { <p class="hint mt-2 text-center">{{ hint() }}</p> }
  `,
})
export class MoneyField {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  readonly value = model('');
  readonly label = input(tr('common.amount'));
  readonly hint = input<string | null>(null);
  readonly fieldId = input(`money-${++nextId}`);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  /** « 30000 » devient « 30 000 » quand on quitte le champ. */
  protected tidy() {
    const minor = this.fmt.parseMoney(this.value());
    if (minor === null) return;
    this.value.set(this.fmt.amount(minor));
    this.box().nativeElement.value = this.value();
  }
}
