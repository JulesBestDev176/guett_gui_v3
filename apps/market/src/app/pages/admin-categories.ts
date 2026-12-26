import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { AdminCategory, MarketArt, MarketColor } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Arts, Field, Swatches, Switch } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Wait } from '../ui/parts';
import { Head } from '../ui/space';

type Draft = Pick<AdminCategory, 'label' | 'color' | 'art' | 'active'> & { code?: string };

/** Rayons du site : une catégorie se masque, elle ne se supprime pas. */
@Component({
  selector: 'gm-admin-categories',
  imports: [ArtImage, Arts, Field, Head, Icon, NgTemplateOutlet, Swatches, Switch, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<gm-head [title]="t('settings.categories')" [sub]="t('categories.sub')"><button type="button" class="btn mini" (click)="edit(fresh)"><gm-icon name="plus" [size]="18" />{{ t('categories.add') }}</button></gm-head><gm-wait [of]="load" />
    @if (editing(); as c) { @if (!c.code) { <form class="card stack" style="--gap:18px" (submit)="save($event, c)"><h2>{{ t('categories.new') }}</h2><ng-container [ngTemplateOutlet]="fields" [ngTemplateOutletContext]="{ $implicit: c }" /></form> } }
    <ng-template #fields let-c><gm-field name="label" [label]="t('settings.categoryName')" [min]="2" [max]="30" [required]="true" [value]="c.label" /><div class="stack" style="--gap:8px"><span class="strong">{{ t('categories.color') }}</span><gm-swatches [value]="c.color" [pick]="setColor" /></div><div class="stack" style="--gap:8px"><span class="strong">{{ t('categories.art') }}</span><gm-arts [value]="c.art" [color]="c.color" [pick]="setArt" /></div><div class="row"><button class="btn mini" [disabled]="busy()">{{ t('common.save') }}</button><button type="button" class="btn mini soft" (click)="editing.set(null)">{{ t('common.cancel') }}</button></div></ng-template>
    @if (load.data(); as all) { <section class="card">@for (c of all; track c.code) { <div class="line" style="flex-wrap:wrap"><span class="thumb" [style.--c]="colors[c.color]" [style.opacity]="c.active ? 1 : .45"><gm-art [name]="c.art" /></span><div style="flex:1 1 150px"><strong>{{ c.label }}</strong><br /><span class="small muted">@if (!c.active) {{{ t('categories.hidden') }}, }{{ t('categories.counts', { online: c.online, total: c.total }) }}</span></div>
          <div class="row" style="--gap:6px"><button type="button" class="round" [disabled]="$first || busy()" [attr.aria-label]="t('categories.up', { name: c.label })" (click)="move($index, -1)"><gm-icon name="up" [size]="18" /></button><button type="button" class="round" [disabled]="$last || busy()" [attr.aria-label]="t('categories.down', { name: c.label })" (click)="move($index, 1)"><gm-icon name="down" [size]="18" /></button><button type="button" class="round" [attr.aria-label]="t('settings.editCategory', { name: c.label })" (click)="edit(c)"><gm-icon name="edit" [size]="18" /></button><gm-switch [on]="c.active" [label]="t('settings.showCategory', { name: c.label })" [disabled]="busy()" [change]="toggle(c)" /></div>
          @if (editing(); as e) { @if (e.code === c.code) { <form class="stack" style="--gap:18px;flex:1 1 100%;padding-top:8px" (submit)="save($event, e)"><ng-container [ngTemplateOutlet]="fields" [ngTemplateOutletContext]="{ $implicit: e }" /></form> } }</div> }</section> }`,
})
export class AdminCategories extends Page {
  protected readonly fresh: Draft = { label: '', color: 'sky', art: 'feeder', active: true };
  protected readonly editing = signal<Draft | null>(null);
  protected readonly load = new Load(() => this.api.get<AdminCategory[]>('/market/admin/categories'));

  protected edit({ code, label, color, art, active }: Draft) {
    this.editing.set({ code, label, color, art, active });
  }
  protected readonly setColor = (color: MarketColor) => this.editing.update((c) => c && { ...c, color });
  protected readonly setArt = (art: MarketArt) => this.editing.update((c) => c && { ...c, art });
  protected save(e: Event, c: Draft) {
    this.store({ ...c, label: this.fields(e)['label'] ?? '' }, true);
  }
  protected toggle(c: AdminCategory) {
    return (active: boolean) => this.store({ ...c, active });
  }
  private store({ code, label, color, art, active }: Draft, done = false) {
    void this.act(async () => {
      this.load.data.set(await this.api.post<AdminCategory[]>('/market/admin/categories', { ...(code ? { code } : {}), label, color, art, active }));
      if (done) this.editing.set(null);
      await this.market.load();
    });
  }
  protected move(index: number, by: number) {
    const codes = (this.load.data() ?? []).map((c) => c.code);
    const [moved] = codes.splice(index, 1);
    if (!moved) return;
    codes.splice(index + by, 0, moved);
    void this.act(async () => {
      this.load.data.set(await this.api.post<AdminCategory[]>('/market/admin/categories/order', { codes }));
      await this.market.load();
    });
  }
}
