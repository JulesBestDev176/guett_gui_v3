import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Meta, RateValue } from '@guettgui/contracts';
import { Format } from '../../core/format/format';
import { Icon } from './icon';

/** Marque « Prévu » : toute prévision est visible comme telle (C-D-6). */
@Component({
  selector: 'gg-forecast',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge badge-forecast" title="Estimation, pas encore réel"><gg-icon name="clock" [size]="14" />Prévu</span>`,
})
export class ForecastChip {}

/** Pourcentage, ou « Pas assez de données » — jamais 0 % faute de données. */
@Component({
  selector: 'gg-rate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rate().value === null) {
      <span class="text-[15px] font-normal text-detail">Pas assez de données</span>
    } @else {
      <span class="tnum">{{ fmt.percent(rate().value) }}</span>
      @if (detail()) { <span class="ml-1 text-[14px] font-normal text-detail">{{ rate().numerator }} sur {{ rate().denominator }}</span> }
    }
  `,
})
export class RateView {
  protected readonly fmt = inject(Format);
  readonly rate = input.required<RateValue>();
  readonly detail = input(false);
}

/** « Qui a fait quoi » sous chaque fiche (ADR 0011). */
@Component({
  selector: 'gg-audit-meta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="mt-4 px-1 text-[13px] leading-5 text-detail">
      {{ verb() }} par <b class="font-medium text-text">{{ meta().createdBy.name }}</b> {{ fmt.when(meta().createdAt) }}
      @if (edited()) { · modifié par <b class="font-medium text-text">{{ meta().updatedBy.name }}</b> {{ fmt.when(meta().updatedAt) }} }
    </p>
  `,
})
export class AuditMeta {
  protected readonly fmt = inject(Format);
  readonly meta = input.required<Meta>();
  readonly verb = input('Créé');
  protected readonly edited = computed(() => this.meta().version > 1 && this.meta().updatedAt !== this.meta().createdAt);
}

/** Pastille ronde avec l'initiale d'un associé. */
@Component({
  selector: 'gg-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `<span class="flex items-center justify-center rounded-full font-bold" [style.width.px]="size()" [style.height.px]="size()" [style.font-size.px]="size() * 0.36" [style.background]="tone()[0]" [style.color]="tone()[1]" aria-hidden="true">{{ initial() }}</span>`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(32);
  /** Deux initiales (« Awa Ndiaye » → « AN »), une seule si un seul mot. */
  protected readonly initial = computed(() => {
    const parts = this.name().trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.charAt(0) ?? '?') + (parts.length > 1 ? (parts.at(-1)?.charAt(0) ?? '') : '')).toUpperCase();
  });
  /** Pastille douce : fond teinté à faible opacité, initiales dans la teinte foncée. */
  protected readonly tone = computed((): [string, string] => {
    const palette: Array<[string, string]> = [
      ['rgb(17 152 74 / 0.12)', '#137338'],
      ['rgb(58 110 196 / 0.12)', '#2f5ea8'],
      ['rgb(91 75 196 / 0.12)', '#5b4bc4'],
      ['rgb(176 112 20 / 0.13)', '#8a5a00'],
      ['rgb(180 52 74 / 0.10)', '#a23a50'],
      ['rgb(31 32 36 / 0.07)', '#45474d'],
    ];
    let h = 0;
    for (const ch of this.name()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return palette[h % palette.length] ?? palette[0]!;
  });
}

/** États communs : chargement, vide, erreur. */
@Component({
  selector: 'gg-state',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (kind()) {
      @case ('loading') {
        <div class="flex flex-col gap-3" aria-busy="true" aria-label="Chargement">
          @for (i of [1, 2, 3]; track i) { <div class="skeleton h-16"></div> }
        </div>
      }
      @case ('error') {
        <div class="card flex flex-col items-center gap-3 py-8 text-center">
          <gg-icon [name]="offline() ? 'wifiOff' : 'warning'" [size]="32" color="var(--color-bad)" />
          <p class="font-medium">{{ offline() ? 'Pas de connexion' : 'Impossible de charger' }}</p>
          <p class="hint">{{ offline() ? 'Les dernières données reviendront dès que le réseau revient.' : message() }}</p>
          <ng-content select="[retry]" />
        </div>
      }
      @default {
        <div class="card flex flex-col items-center gap-2 py-8 text-center">
          <gg-icon [name]="icon()" [size]="32" color="var(--color-dash)" />
          <p class="font-medium">{{ title() }}</p>
          @if (message()) { <p class="hint max-w-[300px]">{{ message() }}</p> }
          <ng-content />
        </div>
      }
    }
  `,
})
export class StateView {
  readonly kind = input<'loading' | 'empty' | 'error'>('empty');
  readonly title = input('Rien pour l’instant');
  readonly message = input('');
  readonly icon = input<import('./icons').IconName>('box');
  readonly offline = input(false);
}
