import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import type { AdPaymentGuide, MyAd } from '@guettgui/contracts';
import { paymentLink } from '@guettgui/domain';
import { whatsapp } from '../core/market';
import { Page } from '../core/page';
import { Icon } from './icon';

/** Comment régler une annonce : l'argent passe hors du site, l'administration confirme ensuite. */
@Component({
  selector: 'gm-pay-guide',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (item().pending; as p) { <div class="stack" style="--gap:18px"><div class="row" style="--gap:12px 40px"><div><span class="small strong">{{ t('pay.amount') }}</span><br /><strong class="num" style="font-size:clamp(34px,4vw,48px)">{{ market.money(p.amountMinor) }}</strong></div>@if (guide().phone; as n) { <div><span class="small strong">{{ t('pay.to') }}</span><br /><strong class="num" style="font-size:clamp(34px,4vw,48px)">{{ market.phone(n) }}</strong></div> }</div>
      @if (guide().info) { <p style="white-space:pre-line" dir="auto">{{ guide().info }}</p> } @else if (!guide().phone && !guide().link) { <p>{{ t('pay.soon') }}</p> }
      <p>{{ t('pay.reference', { number: item().number }) }} {{ item().state === 'ONLINE' ? t('pay.thenMore') : t('pay.thenOnline') }}</p>
      @if (online(); as o) { <div class="row" style="--gap:20px;align-items:center"><a class="btn bright" [href]="o.url" target="_blank" rel="noopener">{{ o.wave ? t('pay.wave') : t('pay.online') }}<gm-icon name="arrow" /></a>@if (code(); as c) { <figure class="qr"><img [src]="c" width="132" height="132" [alt]="t('pay.qr')" /><figcaption class="small">{{ t('pay.scan') }}</figcaption></figure> }</div> }
      @if (link(); as href) { <a class="btn" style="align-self:flex-start" [href]="href" target="_blank" rel="noopener"><gm-icon name="message" />{{ t('pay.tell') }}</a> }</div> }`,
})
export class PayGuide extends Page {
  readonly item = input.required<MyAd>();
  readonly guide = input.required<AdPaymentGuide>();
  protected readonly online = computed(() => {
    const { pending } = this.item();
    return pending ? paymentLink(this.guide().link, Number(this.market.toMajor(pending.amountMinor))) : null;
  });
  /** Sur un ordinateur, le code QR passe le paiement au téléphone. */
  protected readonly code = signal('');
  private readonly draw = effect(() => {
    const url = this.online()?.url;
    if (url) void import('uqr').then(({ renderSVG }) => this.code.set(`data:image/svg+xml,${encodeURIComponent(renderSVG(url, { border: 2 }))}`));
  });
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
  template: `@if (only(); as o) { <p class="row between" style="flex-wrap:nowrap"><span><strong>{{ t('offer.free') }}</strong><br />{{ t('offer.online', { duration: duration(o.months) }) }}</span><input type="hidden" name="months" [value]="o.months" /></p> }
    @else { <fieldset class="choice"><legend class="small strong" style="margin-bottom:10px">{{ legend() }}</legend>@for (o of market.config.offers; track o.months) { <label><input type="radio" name="months" [value]="o.months" [checked]="o.months === (value() ?? market.config.offers[0]?.months)" />{{ duration(o.months) }}@if (o.discountPercent) { <span class="badge" [style.background]="colors.lemon">{{ t('offer.discount', { percent: o.discountPercent }) }}</span> }<strong class="num">{{ o.amountMinor ? market.money(o.amountMinor) : t('offer.free') }}</strong></label> }</fieldset> }`,
})
export class Offers extends Page {
  readonly legend = input.required<string>();
  readonly value = input<number | null>(null);
  /** Une seule durée, gratuite : rien à choisir. */
  protected readonly only = computed(() => (this.market.free && this.market.config.offers.length === 1 ? this.market.config.offers[0] : undefined));
  protected duration(months: number) {
    return months === 1 ? this.t('offer.month') : this.t('offer.months', { count: months });
  }
}
