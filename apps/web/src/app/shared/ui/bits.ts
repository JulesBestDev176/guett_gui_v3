import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Meta, RateValue } from '@guettgui/contracts';
import { Format } from '../../core/format/format';
import { Icon } from './icon';
import { tr } from '../../core/i18n/i18n';
import { serverText } from '../../core/i18n/server-text';

/** Marque « Prévu » : toute prévision est visible comme telle (C-D-6). */
@Component({
  selector: 'gg-forecast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge badge-forecast" [title]="tr('pages.bits.forecastHint')">{{ tr('pages.bits.forecast') }}</span>`,
})
export class ForecastChip {
  protected readonly tr = tr;
}

/** Pourcentage, ou « Pas assez de données » — jamais 0 % faute de données. */
@Component({
  selector: 'gg-rate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (rate().value === null) {
      <span class="text-[15px] font-normal text-detail">{{ tr('pages.bits.notEnough') }}</span>
    } @else {
      <span class="tnum">{{ fmt.percent(rate().value) }}</span>
      @if (detail()) { <span class="ms-1 text-[14px] font-normal text-detail">{{ tr('common.outOf', { numerator: rate().numerator, denominator: rate().denominator }) }}</span> }
    }
  `,
})
export class RateView {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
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
      {{ tr('pages.bits.by', { verb: edited() ? tr('common.modified') : verb() }) }}
      <b class="font-medium text-text">{{ serverText(edited() ? meta().updatedBy.name : meta().createdBy.name) }}</b>
      {{ fmt.when(edited() ? meta().updatedAt : meta().createdAt) }}
    </p>
  `,
})
export class AuditMeta {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  readonly meta = input.required<Meta>();
  readonly verb = input(tr('pages.bits.created'));
  protected readonly edited = computed(() => this.meta().version > 1 && this.meta().updatedAt !== this.meta().createdAt);
}

/** Deux initiales (« Awa Ndiaye » → « AN »), une seule si un seul mot. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.charAt(0) ?? '?') + (parts.length > 1 ? (parts.at(-1)?.charAt(0) ?? '') : '')).toUpperCase();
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
  protected readonly initial = computed(() => initials(this.name()));
  /** Pastille douce : fond de la palette, initiales dans la teinte foncée. */
  protected readonly tone = computed((): [string, string] => {
    const palette: Array<[string, string]> = [
      ['#cdefd8', '#0b5c3a'],
      ['#fff1c7', '#0b5c3a'],
      ['#dff3e6', '#0b5c3a'],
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
        <div class="flex flex-col gap-3" aria-busy="true" [attr.aria-label]="tr('common.batch')">
          @for (i of [1, 2, 3]; track i) { <div class="skeleton h-16"></div> }
        </div>
      }
      @case ('error') {
        <div class="card flex flex-col items-center gap-3 py-8 text-center">
          <gg-icon [name]="offline() ? 'wifiOff' : 'warning'" [size]="32" color="var(--color-bad)" />
          <p class="font-medium">{{ offline() ? tr('common.noConnection') : tr('pages.bits.loadError') }}</p>
          <p class="hint">{{ offline() ? tr('pages.bits.offlineHint') : message() }}</p>
          <ng-content select="[retry]" />
        </div>
      }
      @default {
        <div class="flex flex-col items-center gap-2 py-8 text-center">
          <span class="egg-shape mb-2 flex h-[106px] w-[88px] items-center justify-center bg-[#ddf3e5] pt-2 text-brand-text"><gg-icon [name]="icon()" [size]="36" [stroke]="1.7" /></span>
          <p class="text-[17px] font-bold">{{ title() }}</p>
          @if (message()) { <p class="hint max-w-[300px]">{{ message() }}</p> }
          <ng-content />
        </div>
      }
    }
  `,
})
export class StateView {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  readonly kind = input<'loading' | 'empty' | 'error'>('empty');
  readonly title = input(tr('pages.bits.nothing'));
  readonly message = input('');
  readonly icon = input<import('./icons').IconName>('box');
  readonly offline = input(false);
}
