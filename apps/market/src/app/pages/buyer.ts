import { ChangeDetectionStrategy, Component, computed, Directive, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BuyerPage } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Orders } from '../core/orders';
import { Session } from '../core/session';
import { asOptions, Field, Problem } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';
import { Empty, orderContent, Tile, Wait } from '../ui/parts';
import { Head, OrderRow, Stat } from '../ui/space';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };

@Directive()
abstract class BuyerBase extends Page {
  protected readonly session = inject(Session);
  private readonly known = inject(Orders);
  protected readonly load = new Load(async () => {
    const page = await this.api.get<BuyerPage>('/market/me');
    this.known.remember(page.orders);
    return page;
  });
}

@Component({
  selector: 'gm-buyer-home',
  imports: [RouterLink, ArtImage, Head, OrderRow, Stat, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.hello', { name: session.me()?.user?.fullName?.split(' ')?.[0] })"><a class="btn" routerLink="/annonces">{{ t('cart.browse') }}</a></gm-head><gm-wait [of]="load" />
    @if (load.data(); as me) { @if (current(); as o) { <a class="banner" [style.--c]="colors.sky" style="min-height:240px;text-decoration:none" [routerLink]="['/commandes', o.code]"><gm-art name="truck" kind="big" /><div class="stack" style="--gap:8px"><h2 style="font-size:clamp(30px,4vw,48px)">{{ t('buyer.now.' + o.status) }}</h2><p class="strong">{{ o.shop.name }}, {{ content(o.lines) }}</p></div><span class="btn" style="align-self:flex-start">{{ t('buyer.follow', { code: o.code }) }}</span></a> }
      <div class="stats"><gm-stat [color]="colors.lemon" [label]="t('space.orders')" [value]="me.orders.length" link="/compte/commandes" /><gm-stat [color]="colors.rose" [label]="t('space.favorites')" [value]="me.favorites.length" link="/compte/favoris" /><gm-stat [color]="colors.sun" [label]="t('space.addresses')" [value]="me.addresses.length" link="/compte/adresses" /></div>
      <section class="card"><h2>{{ t('buyer.last') }}</h2>@for (o of me.orders.slice(0, 4); track o.id) { <gm-order-line [order]="o" [who]="o.shop.name" [link]="['/commandes', o.code]" /> } @empty { <p class="muted">{{ t('buyer.noOrder') }}</p> }</section> }`,
})
export class BuyerHome extends BuyerBase {
  protected readonly current = computed(() => this.load.data()?.orders.find((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'));
  protected readonly content = orderContent;
}

@Component({
  selector: 'gm-buyer-orders',
  imports: [RouterLink, Empty, Head, OrderRow, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('buyer.orders')"><a class="btn" routerLink="/annonces">{{ t('buyer.again') }}</a></gm-head><gm-wait [of]="load" />
    @if (load.data(); as me) { <div class="card">@for (o of me.orders; track o.id) { <gm-order-line [order]="o" [who]="o.shop.name" [link]="['/commandes', o.code]" /> } @empty { <gm-empty art="basket" [title]="t('orders.none')" [text]="t('buyer.noneText')" /> }</div> }`,
})
export class BuyerOrders extends BuyerBase {}

@Component({
  selector: 'gm-buyer-favorites',
  imports: [RouterLink, Empty, Head, Tile, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('favorites.title')" /><gm-wait [of]="load" />
    @if (load.data(); as me) { @if (me.favorites.length) { <div class="grid">@for (l of me.favorites; track l.id) { <gm-tile [item]="l" /> }</div> } @else { <gm-empty art="rabbit" [title]="t('favorites.none')" [text]="t('favorites.noneText')"><a class="btn" routerLink="/annonces">{{ t('cart.browse') }}</a></gm-empty> } }`,
})
export class BuyerFavorites extends BuyerBase {}

@Component({
  selector: 'gm-buyer-addresses',
  imports: [Field, Head, Icon, Problem, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('addresses.title')" /><gm-wait [of]="load" />
    @if (load.data(); as me) { <div class="split"><div class="card">@for (a of me.addresses; track $index) { <div class="line"><div style="flex:1"><strong>{{ a.name }}</strong><br /><span class="muted">{{ a.text }}, {{ a.region }}</span></div>@if ($first) { <span class="badge">{{ t('addresses.default') }}</span> }<button type="button" class="round" [disabled]="busy()" [attr.aria-label]="t('addresses.remove', { name: a.name })" (click)="remove($index)"><gm-icon name="close" /></button></div> } @empty { <p class="muted">{{ t('addresses.none') }}</p> }</div>
      <form class="card stack" (submit)="add($event)"><h2>{{ t('addresses.add') }}</h2><gm-field name="name" [label]="t('addresses.name')" [hint]="t('addresses.hint')" [required]="true" /><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="regions[0]?.value ?? ''" /><gm-field name="text" [label]="t('field.address')" [max]="300" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy() || me.addresses.length >= 10">{{ t('common.add') }}</button></form></div> }`,
})
export class BuyerAddresses extends BuyerBase {
  protected readonly regions = asOptions(this.market.config.regions);
  protected add(e: Event) {
    const f = this.fields(e);
    const form = e.target as HTMLFormElement;
    void this.save([...(this.load.data()?.addresses ?? []), { name: f['name'] ?? '', region: f['region'] ?? '', text: f['text'] ?? '' }]).then((ok) => { if (ok) form.reset(); });
  }
  protected remove(i: number) {
    void this.save((this.load.data()?.addresses ?? []).filter((_, n) => n !== i));
  }
  private save(addresses: BuyerPage['addresses']) {
    return this.act(async () => this.load.data.set(await this.api.patch<BuyerPage>('/market/me', { addresses })), true);
  }
}

@Component({
  selector: 'gm-buyer-profile',
  imports: [RouterLink, Field, Head, Problem],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('profile.title')" /><div class="split"><form class="card stack" (submit)="save($event)"><gm-field name="fullName" [label]="t('field.fullName')" [required]="true" autocomplete="name" [value]="session.me()?.user?.fullName ?? ''" /><p class="muted">{{ session.me()?.user?.phone ? market.phone(session.me()?.user?.phone ?? '') : session.me()?.user?.email }}</p><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.save') }}</button></form>
    <div class="stack"><div class="card stack"><h2>{{ t('profile.security') }}</h2><a class="btn outline" routerLink="/mot-de-passe">{{ t('profile.password') }}</a></div>@if (!session.me()?.shop) { <div class="card stack" [style.background]="colors.sun"><h2>{{ t('profile.sellTitle') }}</h2><p>{{ t('profile.sellText') }}</p><a class="btn" routerLink="/ouvrir">{{ t('sell.open') }}</a></div> }</div></div>`,
})
export class BuyerProfile extends Page {
  protected readonly session = inject(Session);
  protected save(e: Event) {
    const { fullName } = this.fields(e);
    void this.act(async () => { await this.api.patch('/market/me', { fullName }); await this.session.reload(); this.toast.show(this.t('common.saved')); }, true);
  }
}
