import { ChangeDetectionStrategy, Component, computed, effect, input, model } from '@angular/core';
import { Icon } from './icon';

/**
 * Compteur à gros boutons (maquette « Ponte ») : ± au pouce, saisie directe possible.
 * `size="lg"` : boutons ronds 72 px et chiffre 64 px ; `sm` : capsule.
 */
@Component({
  selector: 'gg-stepper',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (size() === 'lg') {
      <div class="flex items-center justify-between gap-3">
        <button type="button" class="flex size-[72px] items-center justify-center rounded-full bg-white text-ink shadow-[0_1px_3px_rgb(11_59_34/0.3)] disabled:opacity-40"
          [disabled]="value() <= min()" (click)="step(-1)" [attr.aria-label]="'Moins ' + label()"><gg-icon name="minus" [size]="28" [stroke]="2.25" /></button>
        <input class="font-display tnum w-28 border-0 bg-transparent text-center text-[64px] font-extrabold leading-none text-ink outline-none focus-visible:rounded-xl focus-visible:outline-2 focus-visible:outline-action"
          inputmode="numeric" pattern="[0-9]*" [attr.aria-label]="label()" [value]="value()" (input)="typed($event)" (focus)="select($event)" />
        <button type="button" class="flex size-[72px] items-center justify-center rounded-full bg-action text-white hover:bg-action-hover disabled:opacity-40"
          [disabled]="atMax()" (click)="step(1)" [attr.aria-label]="'Plus ' + label()"><gg-icon name="plus" [size]="28" [stroke]="2.25" /></button>
      </div>
    } @else {
      <div class="flex items-center gap-0.5 rounded-[27px] bg-tile p-1">
        <button type="button" class="flex size-[46px] items-center justify-center rounded-full bg-white shadow-[0_1px_2px_rgb(11_59_34/0.22)] disabled:opacity-40"
          [disabled]="value() <= min()" (click)="step(-1)" [attr.aria-label]="'Moins ' + label()"><gg-icon name="minus" [size]="20" [stroke]="2.25" /></button>
        <input class="tnum font-display w-11 border-0 bg-transparent text-center text-[24px] font-bold text-ink outline-none focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-action"
          inputmode="numeric" pattern="[0-9]*" [attr.aria-label]="label()" [value]="value()" (input)="typed($event)" (focus)="select($event)" />
        <button type="button" class="flex size-[46px] items-center justify-center rounded-full bg-white shadow-[0_1px_2px_rgb(11_59_34/0.22)] disabled:opacity-40"
          [disabled]="atMax()" (click)="step(1)" [attr.aria-label]="'Plus ' + label()"><gg-icon name="plus" [size]="20" [stroke]="2.25" /></button>
      </div>
    }
  `,
})
export class Stepper {
  readonly value = model(0);
  readonly min = input(0);
  readonly max = input<number | null>(null);
  readonly size = input<'lg' | 'sm'>('sm');
  readonly label = input('Quantité');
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
