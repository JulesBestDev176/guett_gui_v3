import { ChangeDetectionStrategy, Component, computed, Directive, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { MarketArt, MarketColor, OpenShopInput, PhoneCodeSent } from '@guettgui/contracts';
import { Page } from '../core/page';
import { Session } from '../core/session';
import { Arts, asOptions, CodeInput, Door, Field, Problem, Swatches } from '../ui/form';
import { ArtImage, Icon } from '../ui/icon';

const OnPush = ChangeDetectionStrategy.OnPush;

@Directive()
abstract class AuthPage extends Page {
  /** Page demandée avant la connexion ; seule une adresse du site est suivie. */
  readonly suite = input<string>();
  protected readonly session = inject(Session);
  protected leave() {
    const next = this.suite();
    return this.router.navigateByUrl(next && /^\/(?!\/)/.test(next) ? next : this.session.home());
  }
}

@Component({
  selector: 'gm-login',
  imports: [RouterLink, Door, Field, Problem],
  changeDetection: OnPush,
  template: `<gm-door color="lemon" [phrase]="t('login.phrase')"><h1>{{ t('login.title') }}</h1><form class="stack" (submit)="login($event)"><gm-field name="identifier" [label]="t('login.identifier')" [hint]="market.config.country.phoneExample" autocomplete="username" [required]="true" /><gm-field name="password" type="password" [label]="t('field.password')" [max]="200" autocomplete="current-password" [required]="true" /><a class="link small" style="align-self:flex-start" routerLink="/mot-de-passe">{{ t('login.forgot') }}</a><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('nav.login') }}</button></form>
    <p>{{ t('login.new') }} <a class="strong" routerLink="/inscription" [queryParams]="{ suite: suite() }">{{ t('login.register') }}</a></p><p class="small muted">{{ t('login.same') }}</p></gm-door>`,
})
export class LoginPage extends AuthPage {
  protected login(e: Event) {
    const f = this.fields(e);
    void this.act(async () => { await this.session.enter('login', { identifier: f['identifier'], password: f['password'] }); await this.leave(); }, true);
  }
}

/** Compte à rebours avant de pouvoir redemander un code. */
@Directive()
abstract class CodePage extends AuthPage {
  protected readonly sent = signal<PhoneCodeSent | null>(null);
  protected readonly wait = signal(0);
  protected phone = '';
  private timer = 0;

  protected async sendCode(purpose: 'REGISTER' | 'RESET') {
    const sent = await this.api.post<PhoneCodeSent>('/auth/market/phone-code', { phone: this.phone, purpose });
    this.sent.set(sent);
    clearInterval(this.timer);
    this.wait.set(sent.resendInSeconds);
    this.timer = window.setInterval(() => { this.wait.update((s) => Math.max(0, s - 1)); if (!this.wait()) clearInterval(this.timer); }, 1000);
  }
  protected back() {
    this.sent.set(null);
    this.problem.set(null);
  }
}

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
  readonly seconds = input.required<number>();
  readonly waiting = input.required<boolean>();
  readonly back = output();
  readonly resend = output();
}

@Component({
  selector: 'gm-register',
  imports: [RouterLink, ArtImage, CodeInput, CodeStep, Door, Field, Problem],
  changeDetection: OnPush,
  template: `<gm-door [color]="sent() ? 'mint' : sells() ? 'sun' : 'sky'" [scene]="sent() ? 2 : sells() ? 1 : 3" [phrase]="sent() ? t('code.phrase') : sells() ? t('register.sellPhrase') : t('register.buyPhrase')">
    @if (sent(); as s) { <h1>{{ t('code.title') }}</h1><gm-code-step [phone]="phone" [minutes]="s.expiresInMinutes" [seconds]="wait()" [waiting]="busy()" (back)="back()" (resend)="resend()"><form class="stack" style="--gap:22px" (submit)="verify($event)"><gm-code /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('code.check') }}</button></form></gm-code-step> }
    <div [hidden]="!!sent()" class="stack" style="--gap:22px"><h1>{{ t('register.title') }}</h1><div class="profiles" role="group" [attr.aria-label]="t('register.why')"><button type="button" class="profile" [style.--c]="colors.sky" [attr.aria-pressed]="!sells()" (click)="sells.set(false)"><gm-art name="basket" />{{ t('register.buy') }}<small>{{ t('register.buyText') }}</small></button><button type="button" class="profile" [style.--c]="colors.sun" [attr.aria-pressed]="sells()" (click)="sells.set(true)"><gm-art name="sheep" />{{ t('register.sell') }}<small>{{ t('register.sellText') }}</small></button></div>
      @if (sells()) { <p>{{ t('register.sellInfo') }} <a class="strong" routerLink="/connexion" [queryParams]="{ suite: '/ouvrir' }">{{ t('nav.login') }}</a></p> }
      <form class="stack" (submit)="register($event)"><gm-field name="fullName" [label]="t('field.fullName')" autocomplete="name" [required]="true" /><gm-field name="phone" type="tel" [label]="market.config.phoneCodes ? t('register.whatsapp') : t('field.phone')" [required]="true" /><gm-field name="password" type="password" [label]="t('field.password')" [min]="8" [max]="200" [help]="t('field.passwordHelp')" autocomplete="new-password" [required]="true" />
        <label class="row small" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" name="terms" required style="width:22px;height:22px;flex:none" /><span>{{ t('register.accept') }} <a routerLink="/conditions" target="_blank">{{ t('register.terms') }}</a> {{ t('register.and') }} <a routerLink="/vie-privee" target="_blank">{{ t('register.privacy') }}</a>.</span></label>
        @if (!sent()) { <gm-problem [text]="problem()" /> }<button class="btn" [disabled]="busy()">{{ market.config.phoneCodes ? t('register.getCode') : t('register.create') }}</button></form>
      <p>{{ t('register.already') }} <a class="strong" routerLink="/connexion" [queryParams]="{ suite: suite() }">{{ t('nav.login') }}</a></p></div></gm-door>`,
})
export class RegisterPage extends CodePage {
  protected readonly choice = signal<boolean | null>(null);
  protected readonly sells = Object.assign(computed(() => this.choice() ?? this.suite() === '/ouvrir'), { set: (v: boolean) => this.choice.set(v) });
  private account = { fullName: '', password: '' };

  protected register(e: Event) {
    const f = this.fields(e);
    this.phone = f['phone'] ?? '';
    this.account = { fullName: f['fullName'] ?? '', password: f['password'] ?? '' };
    void this.act(() => (this.market.config.phoneCodes ? this.sendCode('REGISTER') : this.create()), true);
  }
  protected resend() {
    void this.act(() => this.sendCode('REGISTER'), true);
  }
  protected verify(e: Event) {
    const code = CodeInput.read(this.fields(e));
    void this.act(() => this.create(code), true);
  }
  private async create(code?: string) {
    await this.session.enter('register', { ...this.account, identifier: this.phone, ...(code ? { code } : {}), acceptTerms: true });
    if (this.sells()) await this.router.navigateByUrl('/ouvrir');
    else await this.leave();
  }
}

@Component({
  selector: 'gm-password',
  imports: [RouterLink, CodeInput, CodeStep, Door, Field, Icon, Problem],
  changeDetection: OnPush,
  template: `<gm-door color="rose" [scene]="3" [phrase]="t('password.phrase')">
    @if (sent(); as s) { <h1>{{ t('password.new') }}</h1><gm-code-step [phone]="phone" [minutes]="s.expiresInMinutes" [seconds]="wait()" [waiting]="busy()" (back)="back()" (resend)="resend()"><form class="stack" style="--gap:22px" (submit)="change($event)"><gm-code /><gm-field name="password" type="password" [label]="t('password.new')" [min]="8" [max]="200" [help]="t('field.passwordHelp')" autocomplete="new-password" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.save') }}</button></form></gm-code-step> }
    @else if (mailed()) { <h1>{{ t('password.mailTitle') }}</h1><p>{{ t('password.mailText') }}</p><a class="btn" routerLink="/connexion">{{ t('password.login') }}</a> }
    @else { <h1>{{ t('password.title') }}</h1>
      @if (byMail()) { <p>{{ t('password.byMail') }}</p><form class="stack" (submit)="mail($event)"><gm-field name="email" type="email" [label]="t('field.email')" autocomplete="email" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('password.getMail') }}</button></form> }
      @else { <p>{{ t('password.byPhone') }}</p><form class="stack" (submit)="ask($event)"><gm-field name="phone" type="tel" [label]="t('register.whatsapp')" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('password.getCode') }}</button></form> }
      <div class="row between"><a class="link" routerLink="/connexion"><gm-icon name="back" />{{ t('password.login') }}</a>@if (market.config.phoneCodes) { <button type="button" class="link plain" (click)="byMail.set(!byMail())">{{ byMail() ? t('password.usePhone') : t('password.useMail') }}</button> }</div> }</gm-door>`,
})
export class PasswordPage extends CodePage {
  protected readonly byMail = signal(!this.market.config.phoneCodes);
  protected readonly mailed = signal(false);

  protected ask(e: Event) {
    this.phone = this.fields(e)['phone'] ?? '';
    this.resend();
  }
  protected resend() {
    void this.act(() => this.sendCode('RESET'), true);
  }
  protected mail(e: Event) {
    const { email } = this.fields(e);
    void this.act(async () => { await this.api.post('/auth/forgot-password', { email }); this.mailed.set(true); }, true);
  }
  protected change(e: Event) {
    const f = this.fields(e);
    void this.act(async () => { await this.session.enter('reset-password', { phone: this.phone, code: CodeInput.read(f), password: f['password'] }); await this.leave(); }, true);
  }
}

@Component({
  selector: 'gm-open',
  imports: [RouterLink, Arts, ArtImage, Door, Field, Problem, Swatches],
  changeDetection: OnPush,
  template: `<gm-door [color]="step() ? color() : 'mint'" [scene]="step() ? 2 : 1" [phrase]="step() ? t('open.phrase2') : t('open.phrase1')">
    @if (blocked()) { <h1>{{ t('open.askTitle') }}</h1><p>{{ t('open.askText', { name: session.me()?.farm?.name }) }}</p><a class="btn" routerLink="/">{{ t('nav.home') }}</a> }
    @else { <div class="stack" style="--gap:8px"><span class="strong small">{{ t('open.step', { n: step() + 1 }) }}</span><div class="gauge"><i [style.width.%]="(step() + 1) * 50"></i></div></div><h1 style="font-size:clamp(34px,4.4vw,56px)">{{ step() ? t('open.title2') : t('open.title1') }}</h1>
      <form class="stack" style="--gap:20px" [hidden]="step() === 1" (submit)="next($event)"><gm-field name="name" [label]="t('open.name')" [required]="true" [value]="session.me()?.farm?.name ?? ''" /><div class="two"><gm-field name="region" [label]="t('common.region')" [options]="regions" [value]="regions[0]?.value ?? ''" /><gm-field name="city" [label]="t('open.city')" [required]="true" /></div><gm-field name="phone" type="tel" [label]="t('open.phone')" [help]="t('open.phoneHelp')" [required]="true" [value]="market.phone(session.me()?.user?.phone ?? '')" /><button class="btn">{{ t('common.continue') }}</button></form>
      @if (step()) { <div class="stack" style="--gap:20px"><fieldset><legend class="strong" style="margin-bottom:10px">{{ t('open.color') }}</legend><gm-swatches [value]="color()" [pick]="setColor" /></fieldset><fieldset><legend class="strong" style="margin-bottom:10px">{{ t('open.art') }}</legend><gm-arts [value]="art()" [color]="color()" [pick]="setArt" /></fieldset><div class="banner" [style.--c]="colors[color()]" style="min-height:200px;padding-bottom:22px"><gm-art [name]="art()" kind="big" look="width:42%;height:88%" /><h2 style="max-width:55%;font-size:clamp(24px,2.6vw,36px);overflow-wrap:anywhere">{{ farm().name }}</h2></div><gm-problem [text]="problem()" /><div class="row"><button type="button" class="btn outline" (click)="step.set(0)">{{ t('common.back') }}</button><button type="button" class="btn" style="flex:1" [disabled]="busy()" (click)="open()">{{ t('sell.open') }}</button></div></div> } }</gm-door>`,
})
export class OpenPage extends Page {
  protected readonly session = inject(Session);
  protected readonly step = signal(0);
  protected readonly color = signal<MarketColor>('lemon');
  protected readonly art = signal<MarketArt>('rooster');
  protected readonly farm = signal<Pick<OpenShopInput, 'name' | 'city' | 'region' | 'phone'>>({ name: '', city: '', region: '', phone: '' });
  protected readonly regions = asOptions(this.market.config.regions);
  protected readonly blocked = computed(() => this.session.me()?.farm?.canSell === false);
  protected readonly setColor = (c: MarketColor) => this.color.set(c);
  protected readonly setArt = (a: MarketArt) => this.art.set(a);

  protected next(e: Event) {
    const f = this.fields(e);
    this.farm.set({ name: f['name'] ?? '', city: f['city'] ?? '', region: f['region'] ?? '', phone: f['phone'] ?? '' });
    this.step.set(1);
  }
  protected open() {
    void this.act(async () => {
      await this.api.post('/market/shop', { ...this.farm(), color: this.color(), art: this.art() });
      // Le jeton d'avant ne connaît pas encore l'élevage du compte.
      await this.session.reload();
      await this.router.navigateByUrl('/vendeur');
    }, true);
  }
}
