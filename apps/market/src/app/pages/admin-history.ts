import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdPaymentDecision, AdPaymentHistory } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Empty, Pager, Wait } from '../ui/parts';
import { Head } from '../ui/space';
import { PaymentTabs } from './admin';

const TONES = { CONFIRMED: 'mint', REFUSED: 'coral', CANCELLED: 'sand' } as const;

@Component({
  selector: 'gm-admin-history',
  imports: [Empty, Head, Pager, PaymentTabs, RouterLink, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<gm-head [title]="t('space.payments')" /><gm-payment-tabs />
    <div class="row"><label class="field" for="q" style="flex:1 1 260px;max-width:420px"><span class="sr-only">{{ t('common.search') }}</span><input id="q" type="search" [placeholder]="t('admin.searchHint')" style="background:#fff" (input)="search($event)" /></label><label class="field" for="status"><span class="sr-only">{{ t('payments.decision') }}</span><select id="status" style="background:#fff" (change)="filter($event)"><option value="">{{ t('payments.all') }}</option>@for (s of decisions; track s) { <option [value]="s">{{ t('decision.' + s) }}</option> }</select></label></div><gm-wait [of]="load" />
    @if (load.data(); as p) { @if (p.total) { <section class="card"><p class="row between"><span class="muted">{{ t('payments.sum') }}</span><strong class="num" style="font-size:24px">{{ market.money(p.cashedMinor) }}</strong></p>
        @for (x of p.items; track x.id) { <div class="line" style="flex-wrap:wrap"><div style="flex:1 1 240px"><a class="strong" style="overflow-wrap:anywhere" routerLink="/admin/annonces" [queryParams]="{ q: x.adNumber }"><bdi>{{ x.title }}</bdi></a><br /><span class="small muted">{{ t('mine.reference', { number: x.adNumber }) }}, {{ market.phone(x.phone) }}, {{ t('offer.months', { count: x.months }) }}</span>@if (x.reason) { <br /><span class="small"><bdi>{{ x.reason }}</bdi></span> }</div>
            <div class="small muted" style="flex:0 1 190px">{{ market.moment(x.decidedAt) }}<br />{{ x.by ?? t('payments.automatic') }}</div><span class="badge" [style.background]="tone(x.status)">{{ t('decision.' + x.status) }}</span><strong class="num" style="min-width:90px;text-align:end">{{ market.money(x.amountMinor) }}</strong></div> }</section> }
      @else { <div class="card"><gm-empty art="rooster" [title]="t('payments.none')" /></div> }<gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }`,
})
export class AdminHistory extends Page {
  protected readonly decisions: AdPaymentDecision[] = ['CONFIRMED', 'REFUSED', 'CANCELLED'];
  private word = '';
  private status = '';
  private page = 1;
  private timer = 0;
  protected readonly load = new Load(() => this.api.get<AdPaymentHistory>('/market/admin/payments/history', { q: this.word, status: this.status, page: this.page }));

  protected tone(s: AdPaymentDecision) {
    return this.colors[TONES[s]];
  }
  protected search(e: Event) {
    this.word = (e.target as HTMLInputElement).value.trim();
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.turn(1), 250);
  }
  protected filter(e: Event) {
    this.status = (e.target as HTMLSelectElement).value;
    this.turn(1);
  }
  protected readonly turn = (p: number) => { this.page = p; void this.load.run(); };
}
