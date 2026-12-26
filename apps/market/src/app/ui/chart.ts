import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

export interface ChartPoint {
  label: string;
  value: number;
  /** Valeur écrite en entier, avec son unité. */
  text: string;
}

/** Plus petit nombre rond au-dessus de la plus grande valeur, divisible en deux moitiés lisibles. */
export function ceiling(max: number): number {
  if (max <= 2) return 2;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 6, 8, 10].map((k) => k * unit).find((n) => n >= max && n % 2 === 0) ?? 10 * unit;
}

/** Barres d'une seule mesure dans le temps. La barre visée, à la souris, au doigt ou avec les flèches, donne sa valeur. */
@Component({
  selector: 'gm-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="chart" dir="ltr" role="img" tabindex="0" [attr.aria-label]="summary()" (pointermove)="aim($event)" (pointerdown)="aim($event)" (pointerleave)="active.set(null)" (blur)="active.set(null)" (keydown.arrowleft)="step($event, -1)" (keydown.arrowright)="step($event, 1)">
    <div class="ticks num" aria-hidden="true"><span>{{ short()(top()) }}</span><span>{{ short()(top() / 2) }}</span><span>0</span></div>
    <div class="plot">@for (p of points(); track $index) { <div class="col" [class.on]="active() === $index"><i [style.height.%]="p.value ? (p.value / top()) * 100 : 0" [class.none]="!p.value"></i>@if ($index % every() === shift()) { <span>{{ p.label }}</span> }</div> }
      @if (aimed(); as a) { <div class="tip" [style.left.%]="a.left" [style.transform]="'translateX(-' + a.left + '%)'"><strong class="num">{{ a.point.text }}</strong><span>{{ a.point.label }}</span></div> }</div></div>`,
})
export class Chart {
  readonly points = input.required<ChartPoint[]>();
  readonly short = input.required<(n: number) => string>();
  readonly name = input.required<string>();
  protected readonly active = linkedSignal<ChartPoint[], number | null>({ source: this.points, computation: () => null });
  protected readonly top = computed(() => ceiling(Math.max(0, ...this.points().map((p) => p.value))));
  /** Une étiquette par semaine quand les barres sont fines ; la dernière est toujours écrite. */
  protected readonly every = computed(() => (this.points().length > 12 ? 7 : 1));
  protected readonly shift = computed(() => (this.points().length - 1) % this.every());
  protected readonly aimed = computed(() => {
    const i = this.active();
    const point = i === null ? undefined : this.points()[i];
    return i === null || !point ? null : { point, left: ((i + 0.5) / this.points().length) * 100 };
  });
  protected readonly summary = computed(() => `${this.name()}. ${this.points().filter((p) => p.value).map((p) => `${p.label} : ${p.text}`).join(', ')}`);

  protected aim(e: PointerEvent) {
    const box = (e.currentTarget as HTMLElement).querySelector('.plot')?.getBoundingClientRect();
    if (!box) return;
    const i = Math.floor(((e.clientX - box.left) / box.width) * this.points().length);
    this.active.set(i >= 0 && i < this.points().length ? i : null);
  }
  protected step(e: Event, by: number) {
    e.preventDefault();
    const last = this.points().length - 1;
    this.active.update((i) => (i === null ? last : Math.min(last, Math.max(0, i + by))));
  }
}

export interface RankRow {
  id: string;
  label: string;
  sub: string;
  value: number;
  text: string;
}

/** Classement : un libellé, sa valeur, et une barre à l'échelle de la plus grande. */
@Component({
  selector: 'gm-ranks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ul class="ranks">@for (r of rows(); track r.id) { <li><div><strong>{{ r.label }}</strong><span class="num">{{ r.text }}</span></div><i><b [style.width.%]="(r.value / max()) * 100"></b></i>@if (r.sub) { <span class="small muted">{{ r.sub }}</span> }</li> }</ul>`,
})
export class Ranks {
  readonly rows = input.required<RankRow[]>();
  protected readonly max = computed(() => Math.max(1, ...this.rows().map((r) => r.value)));
}
