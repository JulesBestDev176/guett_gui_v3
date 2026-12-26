import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Advertiser } from '../core/advertiser';
import { Page } from '../core/page';
import { CodeInput, Field, Problem } from './form';
import { Icon } from './icon';

const OnPush = ChangeDetectionStrategy.OnPush;

/** Où le code est parti, et de quoi changer de numéro ou le redemander. Le formulaire est projeté entre les deux. */
@Component({
  selector: 'gm-code-step',
  imports: [Icon],
  changeDetection: OnPush,
  template: `<p>{{ t('code.sent', { phone: phone(), minutes: minutes() }) }}</p><ng-content /><div class="row between"><button type="button" class="link plain" (click)="back.emit()"><gm-icon name="back" />{{ t('code.change') }}</button><button type="button" class="link plain" [disabled]="waiting() || seconds() > 0" (click)="resend.emit()">{{ seconds() ? t('code.wait', { seconds: seconds() }) : t('code.resend') }}</button></div>`,
  host: { class: 'stack', style: '--gap:22px' },
})
export class CodeStep extends Page {
  readonly phone = input.required<string>();
  readonly minutes = input.required<number>();
  /** Instant à partir duquel un autre code peut être demandé. */
  readonly again = input.required<number>();
  readonly waiting = input.required<boolean>();
  readonly back = output();
  readonly resend = output();
  private readonly now = signal(Date.now());
  protected readonly seconds = computed(() => Math.max(0, Math.ceil((this.again() - this.now()) / 1000)));

  constructor() {
    super();
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

/** Code reçu par l'annonceur : une fois juste, son accès est ouvert et la page continue. */
@Component({
  selector: 'gm-phone-code',
  imports: [CodeInput, CodeStep, Problem],
  changeDetection: OnPush,
  host: { style: 'display:contents' },
  template: `@if (advertiser.asked(); as a) { <gm-code-step [phone]="market.phone(market.e164(a.phone))" [minutes]="a.minutes" [again]="a.again" [waiting]="busy()" (back)="advertiser.wait(null)" (resend)="resend(a.phone)"><form class="stack" style="--gap:22px" (submit)="check($event)"><gm-code /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('code.check') }}</button></form></gm-code-step> }`,
})
export class PhoneCode extends Page {
  protected readonly advertiser = inject(Advertiser);
  readonly opened = output();

  protected resend(phone: string) {
    void this.act(async () => { await this.advertiser.ask(phone); if (!this.advertiser.asked()) this.opened.emit(); }, true);
  }
  protected check(e: Event) {
    const code = CodeInput.read(this.fields(e));
    void this.act(async () => { await this.advertiser.open(code); this.opened.emit(); }, true);
  }
}

/** Demande le numéro WhatsApp, puis le code, avant de montrer les annonces de ce numéro. */
@Component({
  selector: 'gm-phone-gate',
  imports: [Field, PhoneCode, Problem],
  changeDetection: OnPush,
  template: `<div class="card stack" style="--gap:20px;max-width:560px">@if (advertiser.asked()) { <h2 style="font-size:32px">{{ t('code.title') }}</h2><gm-phone-code /> }
    @else { <p>{{ t('gate.text') }}</p><form class="stack" (submit)="ask($event)"><gm-field name="phone" type="tel" [label]="t('field.whatsapp')" [required]="true" /><gm-problem [text]="problem()" />
      @if (advertiser.access()?.verified === false) { <p class="error" role="alert">{{ t('gate.down') }}</p> }<button class="btn" [disabled]="busy()">{{ t('gate.ask') }}</button></form> }</div>`,
})
export class PhoneGate extends Page {
  protected readonly advertiser = inject(Advertiser);
  protected ask(e: Event) {
    const { phone } = this.fields(e);
    void this.act(() => this.advertiser.ask(phone ?? ''), true);
  }
}
