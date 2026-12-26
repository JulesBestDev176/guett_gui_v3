import { ChangeDetectionStrategy, Component, computed, effect, input, model } from '@angular/core';
import { Icon } from './icon';
import { tr } from '../../core/i18n/i18n';

/**
 * Compteur à gros boutons (maquette « Ponte ») : ± au pouce, saisie directe possible.
 * `size="lg"` : le chiffre dans un œuf ; `sm` : en ligne.
 */
@Component({
  selector: 'gg-stepper',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (size() === 'lg') {
      <div class="flex items-center justify-center gap-5">
        <button type="button" class="flex size-[60px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint disabled:bg-[#eef4f0] disabled:text-[#9aa8a0]"
          [disabled]="value() <= min()" (click)="step(-1)" [attr.aria-label]="tr('pages.stepper.minus', { label: label() })"><gg-icon name="minus" [size]="24" [stroke]="2.4" /></button>
        <div class="egg-shape flex h-[166px] w-[142px] flex-col items-center justify-center bg-[#ddf3e5] pt-4 text-brand-text">
          <input class="tnum w-28 border-0 bg-transparent text-center text-[56px] font-bold leading-none tracking-[-0.04em] text-brand-text outline-none focus-visible:rounded-xl focus-visible:outline-2 focus-visible:outline-action"
            inputmode="numeric" pattern="[0-9]*" [attr.aria-label]="label()" [value]="value()" (input)="typed($event)" (focus)="select($event)" />
          <span class="mt-1 max-w-[96px] text-center text-[13px] font-semibold leading-tight" aria-hidden="true">{{ label() }}</span>
        </div>
        <button type="button" class="flex size-[60px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint disabled:bg-[#eef4f0] disabled:text-[#9aa8a0]"
          [disabled]="atMax()" (click)="step(1)" [attr.aria-label]="tr('pages.stepper.plus', { label: label() })"><gg-icon name="plus" [size]="24" [stroke]="2.4" /></button>
      </div>
    } @else {
      <div class="flex items-center gap-1">
        <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint disabled:bg-[#eef4f0] disabled:text-[#9aa8a0]"
          [disabled]="value() <= min()" (click)="step(-1)" [attr.aria-label]="tr('pages.stepper.minus', { label: label() })"><gg-icon name="minus" [size]="19" [stroke]="2.4" /></button>
        <input class="tnum w-10 border-0 bg-transparent text-center text-[20px] font-bold text-ink outline-none focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-action"
          inputmode="numeric" pattern="[0-9]*" [attr.aria-label]="label()" [value]="value()" (input)="typed($event)" (focus)="select($event)" />
        <button type="button" class="flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text hover:bg-brand-tint disabled:bg-[#eef4f0] disabled:text-[#9aa8a0]"
          [disabled]="atMax()" (click)="step(1)" [attr.aria-label]="tr('pages.stepper.plus', { label: label() })"><gg-icon name="plus" [size]="19" [stroke]="2.4" /></button>
      </div>
    }
  `,
})
export class Stepper {
  protected readonly tr = tr;
  readonly value = model(0);
  readonly min = input(0);
  readonly max = input<number | null>(null);
  readonly size = input<'lg' | 'sm'>('sm');
  readonly label = input(tr('common.quantity'));
  protected readonly atMax = computed(() => this.max() !== null && this.value() >= this.max()!);

  constructor() {
    // Clamp la valeur quand le max diminue dynamiquement.
    effect(() => {
      const m = this.max();
      if (m !== null && this.value() > m) this.value.set(Math.max(this.min(), m));
    });
  }

  step(d: number) {
    this.set(this.value() + d);
  }

  typed(e: Event) {
    const el = e.target as HTMLInputElement;
    const n = parseInt(el.value.replace(/\D/g, ''), 10);
    this.set(Number.isFinite(n) ? n : 0);
    el.value = String(this.value());
  }

  select(e: Event) {
    (e.target as HTMLInputElement).select();
  }

  private set(n: number) {
    let v = Math.max(this.min(), n);
    if (this.max() !== null) v = Math.min(this.max()!, v);
    this.value.set(v);
  }
}
