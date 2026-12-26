import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import type { MarketOrderView, Meta } from '@guettgui/contracts';
import { Page } from '../core/page';
import { OrderBadge, orderContent } from './parts';

const OnPush = ChangeDetectionStrategy.OnPush;

@Component({
  selector: 'gm-head',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<div class="row between" style="--gap:16px"><div><h1>{{ title() }}</h1>@if (sub()) { <p class="muted" style="margin-top:8px">{{ sub() }}</p> }</div><ng-content /></div>`,
})
export class Head {
  readonly title = input.required<string>();
  readonly sub = input('');
}

@Component({
  selector: 'gm-stat',
  imports: [NgTemplateOutlet, RouterLink],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<ng-template #body><span>{{ label() }}</span><strong class="num">{{ value() }}</strong></ng-template>
    @if (link(); as l) { <a class="stat" [style.--c]="color()" [routerLink]="l"><ng-container [ngTemplateOutlet]="body" /></a> } @else { <div class="stat" [style.--c]="color()"><ng-container [ngTemplateOutlet]="body" /></div> }`,
})
export class Stat {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly color = input.required<string>();
  readonly link = input<string | null>(null);
}

@Component({
  selector: 'gm-order-line',
  imports: [RouterLink, OrderBadge],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<a class="line" style="text-decoration:none" [routerLink]="link()"><div style="flex:1"><strong>{{ who() }}</strong><br /><span class="small muted">{{ order().code }}, {{ market.date(order().createdAt) }}, {{ content() }}</span></div><div style="text-align:right"><strong class="num">{{ market.money(order().totalMinor) }}</strong><br /><gm-order-badge [status]="order().status" /></div></a>`,
})
export class OrderRow extends Page {
  readonly order = input.required<MarketOrderView>();
  readonly who = input.required<string>();
  readonly link = input.required<string[]>();
  protected readonly content = computed(() => orderContent(this.order().lines));
}

/** Qui a ajouté et modifié (ADR 0011). */
@Component({
  selector: 'gm-audit-meta',
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `<span class="small muted audit-meta">{{ t('meta.created', { name: meta().createdBy.name, date: market.date(meta().createdAt) }) }}@if (meta().version > 1) {, {{ t('meta.updated', { name: meta().updatedBy.name, date: market.date(meta().updatedAt) }) }}}</span>`,
})
export class AuditMeta extends Page {
  readonly meta = input.required<Meta>();
}
