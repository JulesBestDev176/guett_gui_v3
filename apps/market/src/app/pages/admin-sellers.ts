import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminSeller, BlockedPhoneRow, Page as Results } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Empty, Pager, Wait } from '../ui/parts';
import { Head } from '../ui/space';
import { Reason, SellerPhone } from './admin';

@Component({
  selector: 'gm-admin-sellers',
  imports: [Empty, Head, Pager, Reason, RouterLink, SellerPhone, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<gm-head [title]="t('space.sellers')" [sub]="t('sellers.sub')" />
    <div class="row"><label class="field" for="q" style="flex:1 1 260px;max-width:420px"><span class="sr-only">{{ t('common.search') }}</span><input id="q" type="search" [placeholder]="t('sellers.searchHint')" style="background:#fff" (input)="search($event)" /></label><label class="field" for="sort"><span class="sr-only">{{ t('sellers.sort') }}</span><select id="sort" style="background:#fff" (change)="order($event)"><option value="recent">{{ t('sellers.recent') }}</option><option value="paid">{{ t('sellers.paid') }}</option><option value="ads">{{ t('sellers.most') }}</option></select></label></div><gm-wait [of]="load" />
    @if (load.data(); as p) { @for (s of p.items; track s.phone) { <article class="card stack" style="--gap:14px"><div class="row between" style="--gap:14px"><div><h2 style="font-size:22px">@if (s.name) { <bdi>{{ s.name }}</bdi><br /> }<gm-seller-phone [phone]="s.phone" /></h2><span class="small muted">{{ market.place(s) }}. {{ t('sellers.since', { date: market.date(s.firstAt) }) }}</span></div>@if (s.blocked) { <span class="badge" [style.background]="colors.coral">{{ t('sellers.blocked') }}</span> }</div>
          <dl class="facts"><div><dt>{{ t('space.listings') }}</dt><dd class="num">{{ s.ads }}</dd></div><div><dt>{{ t('sellers.online') }}</dt><dd class="num">{{ s.online }}</dd></div><div><dt>{{ t('sellers.total') }}</dt><dd class="num">{{ market.money(s.paidMinor) }}</dd></div><div><dt>{{ t('sellers.views') }}</dt><dd class="num">{{ market.count(s.views) }}</dd></div><div><dt>{{ t('sellers.contacts') }}</dt><dd class="num">{{ market.count(s.contacts) }}</dd></div></dl>
          @if (asking() === s.phone) { <gm-reason [hint]="t('admin.reason')" [action]="t('admin.blockPhone')" [waiting]="busy()" [send]="block" [cancel]="close" /> }
          @else { <div class="row"><a class="btn mini outline" routerLink="/admin/annonces" [queryParams]="{ q: s.phone.slice(1) }">{{ t('sellers.see') }}</a>@if (!s.blocked) { <button type="button" class="btn mini soft" (click)="asking.set(s.phone)">{{ t('admin.blockPhone') }}</button> }</div> }</article> }
      @empty { <div class="card"><gm-empty art="hen" [title]="t('sellers.none')" /></div> }<gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }
    @if (phones.data(); as list) { @if (list.length) { <section class="card"><h2>{{ t('admin.blockedPhones') }}</h2>@for (b of list; track b.phone) { <div class="line" style="flex-wrap:wrap"><div style="flex:1 1 220px"><strong>{{ market.phone(b.phone) }}</strong><br /><span class="small muted"><bdi>{{ b.reason }}</bdi>, {{ b.by }}, {{ market.date(b.blockedAt) }}</span></div><button type="button" class="btn mini soft" [disabled]="busy()" (click)="unblock(b)">{{ t('admin.unblock') }}</button></div> }</section> } }`,
})
export class AdminSellers extends Page {
  protected readonly asking = signal('');
  protected readonly close = () => this.asking.set('');
  private word = '';
  private sort = 'recent';
  private page = 1;
  private timer = 0;
  protected readonly load = new Load(() => this.api.get<Results<AdminSeller>>('/market/admin/sellers', { q: this.word, sort: this.sort, page: this.page }));
  protected readonly phones = new Load(() => this.api.get<BlockedPhoneRow[]>('/market/admin/phones'));

  protected search(e: Event) {
    this.word = (e.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.turn(1), 250);
  }
  protected order(e: Event) {
    this.sort = (e.target as HTMLSelectElement).value;
    this.turn(1);
  }
  protected readonly turn = (p: number) => { this.page = p; void this.load.run(); };
  protected readonly block = (reason: string) => {
    void this.act(async () => {
      this.phones.data.set(await this.api.post<BlockedPhoneRow[]>('/market/admin/phones/block', { phone: this.asking(), reason }));
      this.close();
      await this.load.run();
    });
  };
  protected unblock(b: BlockedPhoneRow) {
    void this.act(async () => { this.phones.data.set(await this.api.post<BlockedPhoneRow[]>('/market/admin/phones/unblock', { phone: b.phone })); await this.load.run(); });
  }
}
