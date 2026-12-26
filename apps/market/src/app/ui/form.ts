import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, input, viewChild } from '@angular/core';
import type { MarketArt, MarketColor } from '@guettgui/contracts';
import { COLORS } from '../core/market';
import { Page } from '../core/page';
import { ArtImage } from './icon';

const OnPush = ChangeDetectionStrategy.OnPush;
// Recopié pour ne pas embarquer Zod dans le site ; le type refuse un code inconnu du contrat.
const ARTS: MarketArt[] = ['rooster', 'hen', 'chick', 'guineafowl', 'sheep', 'ram', 'goat', 'cow', 'rabbit', 'feed', 'basket', 'feeder', 'drinker', 'incubator'];
let sequence = 0;

/** Champ natif avec son libellé : le formulaire qui l'entoure le lit par son nom. */
@Component({
  selector: 'gm-field',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<label class="field" [for]="id">{{ label() }}
    @if (options(); as list) { <select [id]="id" [name]="name()">@for (o of list; track o.value) { <option [value]="o.value" [selected]="o.value === value()">{{ o.label }}</option> }</select> }
    @else if (long()) { <textarea [id]="id" [name]="name()" [required]="required()" [attr.maxlength]="max()" [placeholder]="hint()" [value]="value()"></textarea> }
    @else if (type() === 'tel') { <span class="phone"><span>{{ market.config.country.phonePrefix }}</span><input [id]="id" [name]="name()" type="tel" inputmode="tel" autocomplete="tel-national" [placeholder]="market.config.country.phoneExample" [value]="value()" [required]="required()" /></span> }
    @else { <input [id]="id" [name]="name()" [type]="type() === 'money' ? 'text' : type()" [attr.inputmode]="type() === 'money' || numeric() ? 'numeric' : null" [attr.autocomplete]="autocomplete()" [attr.minlength]="min()" [attr.maxlength]="max()" [placeholder]="hint()" [value]="value()" [required]="required()" /> }
    @if (help()) { <small>{{ help() }}</small> }</label>`,
})
export class Field extends Page {
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly type = input<'text' | 'tel' | 'email' | 'password' | 'search' | 'money'>('text');
  readonly value = input('');
  readonly hint = input('');
  readonly help = input('');
  readonly required = input(false);
  readonly numeric = input(false);
  readonly long = input(false);
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(120);
  readonly autocomplete = input<string | null>(null);
  readonly options = input<Array<{ value: string; label: string }> | null>(null);
  protected readonly id = `f${++sequence}`;
}

@Component({
  selector: 'gm-swatches',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<div class="swatches">@for (c of all; track c) { <button type="button" [style.--c]="colors[c]" [attr.aria-pressed]="c === value()" [attr.aria-label]="t('color.' + c)" (click)="pick()(c)"></button> }</div>`,
})
export class Swatches extends Page {
  readonly value = input.required<MarketColor>();
  readonly pick = input.required<(c: MarketColor) => void>();
  protected readonly all = Object.keys(COLORS) as MarketColor[];
}

@Component({
  selector: 'gm-arts',
  imports: [ArtImage],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<div class="row">@for (a of all; track a) { <button type="button" class="round" style="width:68px;height:68px;border-radius:21px;padding:6px" [style.background]="a === value() ? colors[color()] : null" [attr.aria-pressed]="a === value()" [attr.aria-label]="t('art.' + a)" (click)="pick()(a)"><gm-art [name]="a" look="width:100%;height:100%" /></button> }</div>`,
})
export class Arts extends Page {
  readonly value = input.required<MarketArt>();
  readonly color = input.required<MarketColor>();
  readonly pick = input.required<(a: MarketArt) => void>();
  protected readonly all = ARTS;
}

/** Interrupteur accessible. */
@Component({
  selector: 'gm-switch',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<button type="button" class="switch" role="switch" [attr.aria-checked]="on()" [attr.aria-label]="label()" [disabled]="disabled()" (click)="change()(!on())"></button>`,
})
export class Switch {
  readonly on = input.required<boolean>();
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly change = input.required<(on: boolean) => void>();
}

/** Page à deux côtés : le formulaire, puis un décor où le fermier attend. */
@Component({
  selector: 'gm-door',
  changeDetection: OnPush,
  template: `<div class="door"><div class="form"><ng-content /></div><div class="canvas" [style.--c]="colors[color()]"><h2>{{ phrase() }}</h2><svg aria-hidden="true" viewBox="0 150 1100 750" preserveAspectRatio="xMidYMax slice"><rect x="-900" y="786" width="3000" height="140" fill="#0b3d2a" opacity=".16" /><use [attr.href]="place()" x="-250" width="1700" height="900" /><use href="#farmer" x="400" y="172" width="384" height="640" /></svg></div></div>`,
})
export class Door extends Page {
  readonly color = input.required<MarketColor>();
  readonly phrase = input.required<string>();
  readonly scene = input(0);
  protected readonly place = computed(() => `#scene${this.scene()}`);
}

/** Six cases, une par chiffre ; un code collé ou proposé par le téléphone les remplit toutes. */
@Component({
  selector: 'gm-code',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<div class="codes" role="group" [attr.aria-label]="t('code.group')">@for (n of [1, 2, 3, 4, 5, 6]; track n) { <input inputmode="numeric" pattern="[0-9]" required [name]="'digit' + n" [attr.autocomplete]="n === 1 ? 'one-time-code' : 'off'" [attr.aria-label]="t('code.digit', { n })" (input)="spread($event)" (keydown.backspace)="back($event)" (focus)="select($event)" /> }</div>`,
})
export class CodeInput extends Page {
  static read(fields: Record<string, string>) {
    return [1, 2, 3, 4, 5, 6].map((n) => fields[`digit${n}`] ?? '').join('');
  }
  protected spread(e: Event) {
    let box = e.target as HTMLInputElement | null;
    const digits = (box?.value ?? '').replace(/\D/g, '');
    if (box && !digits) box.value = '';
    for (const d of digits) {
      if (!box) return;
      box.value = d;
      const next = box.nextElementSibling as HTMLInputElement | null;
      if (next) next.focus();
      box = next;
    }
  }
  protected back(e: Event) {
    const box = e.target as HTMLInputElement;
    if (!box.value) (box.previousElementSibling as HTMLInputElement | null)?.focus();
  }
  protected select(e: Event) {
    (e.target as HTMLInputElement).select();
  }
}

@Component({
  selector: 'gm-problem',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `@if (text(); as p) { <p #line class="error" role="alert">{{ p }}</p> }`,
})
export class Problem {
  readonly text = input.required<string | null>();
  private readonly line = viewChild<ElementRef<HTMLElement>>('line');

  constructor() {
    // Sur un téléphone, le message peut naître hors de l'écran : il vient sous les yeux.
    afterRenderEffect(() => this.line()?.nativeElement.scrollIntoView({ block: 'center' }));
  }
}
