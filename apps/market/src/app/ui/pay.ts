import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { AdPaymentGuide, MyAd } from '@guettgui/contracts';
import { whatsapp } from '../core/market';
import { Page } from '../core/page';
import { Icon } from './icon';

/** Comment régler une annonce : l'argent passe hors du site, l'administration confirme ensuite. */
@Component({
  selector: 'gm-pay-guide',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (item().pending; as p) { <div class="stack" style="--gap:18px"><div class="row" style="--gap:12px 40px"><div><span class="small strong">{{ t('pay.amount') }}</span><br /><strong class="num" style="font-size:clamp(34px,4vw,48px)">{{ market.money(p.amountMinor) }}</strong></div>@if (guide().phone; as n) { <div><span class="small strong">{{ t('pay.to') }}</span><br /><strong class="num" style="font-size:clamp(34px,4vw,48px)">{{ market.phone(n) }}</strong></div> }</div>
      @if (guide().info) { <p style="white-space:pre-line">{{ guide().info }}</p> } @else if (!guide().phone) { <p>{{ t('pay.soon') }}</p> }
      <p>{{ t('pay.reference', { number: item().number }) }} {{ item().state === 'ONLINE' ? t('pay.thenMore') : t('pay.thenOnline') }}</p>
      @if (link(); as href) { <a class="btn" style="align-self:flex-start" [href]="href" target="_blank" rel="noopener"><gm-icon name="message" />{{ t('pay.tell') }}</a> }</div> }`,
})
export class PayGuide extends Page {
  readonly item = input.required<MyAd>();
  readonly guide = input.required<AdPaymentGuide>();
  protected readonly link = computed(() => {
    const { pending, number, title } = this.item();
    const to = this.guide().contactPhone ?? this.guide().phone;
    return to && pending ? whatsapp(to, this.t('pay.message', { amount: this.market.money(pending.amountMinor), number, title })) : null;
  });
}

/** Choix de la durée, avec le prix de chacune. */
@Component({
  selector: 'gm-offers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<fieldset class="choice"><legend class="small strong" style="margin-bottom:10px">{{ legend() }}</legend>@for (o of market.config.offers; track o.months) { <label><input type="radio" name="months" [value]="o.months" [checked]="o.months === (value() ?? market.config.offers[0]?.months)" />{{ duration(o.months) }}@if (o.discountPercent) { <span class="badge" [style.background]="colors.lemon">{{ t('offer.discount', { percent: o.discountPercent }) }}</span> }<strong class="num">{{ o.amountMinor ? market.money(o.amountMinor) : t('offer.free') }}</strong></label> }</fieldset>`,
})
export class Offers extends Page {
  readonly legend = input.required<string>();
  readonly value = input<number | null>(null);
  protected duration(months: number) {
    return months === 1 ? this.t('offer.month') : this.t('offer.months', { count: months });
  }
}
