import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdDecisionInput, ExtendAdInput, MyAd, MyAdResult, MyAdsPage } from '@guettgui/contracts';
import { Advertiser } from '../core/advertiser';
import { ApiError } from '../core/api';
import { Load, Page } from '../core/page';
import { PhoneGate } from '../ui/code';
import { Icon } from '../ui/icon';
import { Empty, StateBadge, Thumb, Wait } from '../ui/parts';
import { Offers, PayGuide } from '../ui/pay';
import { AuditMeta } from '../ui/space';

/** Annonces d'un numéro : ce qu'il reste de temps, ce qu'il faut payer, et les gestes utiles. */
@Component({
  selector: 'gm-mine',
  imports: [RouterLink, AuditMeta, Empty, Icon, Offers, PayGuide, PhoneGate, StateBadge, Thumb, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="wrap stack" style="--gap:26px;padding-block:20px 90px"><h1>{{ t('nav.mine') }}</h1>
    @if (!advertiser.access()?.verified) { <gm-phone-gate /> }
    @else { <div class="row between"><span class="strong">{{ market.phone(advertiser.access()!.phone) }}</span><div class="row"><button type="button" class="btn mini soft" (click)="advertiser.leave()">{{ t('mine.leave') }}</button><a class="btn mini" routerLink="/publier"><gm-icon name="plus" />{{ t('publish.cta') }}</a></div></div><gm-wait [of]="load" />
      @if (load.data(); as d) { @for (a of d.ads; track a.id) { <article class="card stack" style="--gap:18px"><div class="row" style="--gap:16px;align-items:flex-start"><gm-thumb [photo]="a.photos[0]" [art]="a.art" [color]="colors[a.color]" /><div style="flex:1 1 220px"><h2 style="font-size:26px;overflow-wrap:anywhere"><bdi>{{ a.title }}</bdi></h2><strong class="num">{{ market.money(a.priceMinor) }}</strong><p class="muted">{{ situation(a) }}</p></div><gm-state [state]="a.state" /></div>
          @if (a.reason) { <p class="strong" dir="auto">{{ a.reason }}</p> }
          @if (a.views || a.contacts) { <div class="row" style="--gap:8px 24px"><span class="row" style="--gap:8px"><gm-icon name="eye" />{{ t('mine.views', { count: a.views }) }}</span><span class="row" style="--gap:8px"><gm-icon name="phone" />{{ t('mine.contacts', { count: a.contacts }) }}</span></div> }
          @if (a.pending?.amountMinor) { <div class="card white">@if (a.state === 'ONLINE') { <h3 style="margin-bottom:14px">{{ t('mine.extending') }}</h3> }<gm-pay-guide [item]="a" [guide]="d.guide" /></div> }
          @if (extending() === a.id) { <form class="card white stack" (submit)="extend($event, a)"><gm-offers [legend]="t('mine.howLong')" /><div class="row"><button class="btn mini" [disabled]="busy()">{{ t('common.confirm') }}</button><button type="button" class="btn mini soft" (click)="extending.set('')">{{ t('common.cancel') }}</button></div></form> }
          @if (a.state !== 'BLOCKED') { <div class="row">@if (a.state === 'SOLD' || a.state === 'WITHDRAWN') { <button type="button" class="btn mini" [disabled]="busy()" (click)="decide(a, 'OPEN')">{{ t('mine.reopen') }}</button> }
            @else { @if (extending() !== a.id && !a.pending) { <button type="button" class="btn mini" (click)="extending.set(a.id)">{{ a.state === 'ONLINE' ? t('mine.extend') : t('mine.again') }}</button> }@if (a.state === 'ONLINE') { <a class="btn mini outline" [routerLink]="['/annonces', a.id]">{{ t('done.see') }}</a> }<a class="btn mini outline" [routerLink]="['/mes-annonces', a.id]"><gm-icon name="edit" [size]="18" />{{ t('common.edit') }}</a><button type="button" class="btn mini outline" [disabled]="busy()" (click)="decide(a, 'SOLD')"><gm-icon name="check" [size]="18" />{{ t('mine.sold') }}</button><button type="button" class="btn mini soft" [disabled]="busy()" (click)="decide(a, 'WITHDRAWN')">{{ t('mine.withdraw') }}</button> }</div> }
          <gm-audit-meta [meta]="a.meta" /></article> }
        @empty { <gm-empty art="chick" [title]="t('mine.none')" [text]="t('mine.noneText')"><a class="btn" routerLink="/publier">{{ t('publish.cta') }}</a></gm-empty> } } }</div>`,
})
export class MinePage extends Page {
  protected readonly advertiser = inject(Advertiser);
  protected readonly extending = signal('');
  protected readonly load = new Load(() => this.advertiser.send<MyAdsPage>('GET', ''), false);

  constructor() {
    super();
    effect(() => {
      const open = !!this.advertiser.access()?.verified;
      untracked(() => { if (open) void this.load.run(); else this.load.data.set(undefined); });
    });
  }

  protected situation(a: MyAd): string {
    if (a.state === 'ONLINE' && a.endsOn) {
      const date = this.market.day(a.endsOn);
      if (!a.daysLeft) return this.t('mine.lastDay');
      return a.daysLeft === 1 ? this.t('mine.dayLeft', { date }) : this.t('mine.daysLeft', { date, count: a.daysLeft });
    }
    if (a.state === 'ENDED') return a.endsOn ? this.t('mine.endedOn', { date: this.market.day(a.endsOn) }) : this.t('mine.unpaid');
    return this.t('mine.reference', { number: a.number });
  }
  private replace({ ad, guide }: MyAdResult) {
    this.load.data.update((d) => d && { ...d, guide, ads: d.ads.map((a) => (a.id === ad.id ? ad : a)) });
  }
  protected decide(a: MyAd, decision: AdDecisionInput['decision']) {
    void this.act(async () => this.replace(await this.advertiser.send<MyAdResult>('POST', `/${a.id}/decision`, { decision })));
  }
  protected extend(e: Event, a: MyAd) {
    const months = Number(this.fields(e)['months']);
    const offer = this.market.config.offers.find((o) => o.months === months);
    if (!offer) return;
    const body: ExtendAdInput = { months, expectedAmountMinor: offer.amountMinor };
    void this.act(async () => {
      try {
        this.replace(await this.advertiser.send<MyAdResult>('POST', `/${a.id}/extend`, body));
        this.extending.set('');
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) await this.market.load();
        throw error;
      }
    });
  }
}
