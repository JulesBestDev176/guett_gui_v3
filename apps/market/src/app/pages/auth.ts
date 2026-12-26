import { ChangeDetectionStrategy, Component, Directive, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PhoneCodeSent } from '@guettgui/contracts';
import { Page } from '../core/page';
import { Session } from '../core/session';
import { CodeStep } from '../ui/code';
import { CodeInput, Door, Field, Problem } from '../ui/form';
import { Icon } from '../ui/icon';

const OnPush = ChangeDetectionStrategy.OnPush;

@Directive()
abstract class AuthPage extends Page {
  /** Page demandée avant la connexion ; seule une adresse du site est suivie. */
  readonly suite = input<string>();
  protected readonly session = inject(Session);
  protected leave() {
    const next = this.suite();
    return this.router.navigateByUrl(next && /^\/(?!\/)/.test(next) ? next : '/admin');
  }
}

@Component({
  selector: 'gm-login',
  imports: [RouterLink, Door, Field, Problem],
  changeDetection: OnPush,
  template: `<gm-door color="lemon" [phrase]="t('login.phrase')"><h1>{{ t('login.title') }}</h1><form class="stack" (submit)="login($event)"><gm-field name="identifier" [label]="t('login.identifier')" [hint]="market.config.country.phoneExample" autocomplete="username" [required]="true" /><gm-field name="password" type="password" [label]="t('field.password')" [max]="200" autocomplete="current-password" [required]="true" /><a class="link small" style="align-self:flex-start" routerLink="/mot-de-passe">{{ t('login.forgot') }}</a><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('nav.login') }}</button></form>
    <p class="small muted">{{ t('login.same') }}</p></gm-door>`,
})
export class LoginPage extends AuthPage {
  protected login(e: Event) {
    const f = this.fields(e);
    void this.act(async () => { await this.session.enter('login', { identifier: f['identifier'], password: f['password'] }); await this.leave(); }, true);
  }
}

@Component({
  selector: 'gm-password',
  imports: [RouterLink, CodeInput, CodeStep, Door, Field, Icon, Problem],
  changeDetection: OnPush,
  template: `<gm-door color="rose" [scene]="3" [phrase]="t('password.phrase')">
    @if (sent(); as s) { <h1>{{ t('password.new') }}</h1><gm-code-step [phone]="phone" [minutes]="s.expiresInMinutes" [again]="again()" [waiting]="busy()" (back)="back()" (resend)="resend()"><form class="stack" style="--gap:22px" (submit)="change($event)"><gm-code /><gm-field name="password" type="password" [label]="t('password.new')" [min]="8" [max]="200" [help]="t('field.passwordHelp')" autocomplete="new-password" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('common.save') }}</button></form></gm-code-step> }
    @else if (mailed()) { <h1>{{ t('password.mailTitle') }}</h1><p>{{ t('password.mailText') }}</p><a class="btn" routerLink="/connexion">{{ t('password.login') }}</a> }
    @else { <h1>{{ t('password.title') }}</h1>
      @if (byMail()) { <p>{{ t('password.byMail') }}</p><form class="stack" (submit)="mail($event)"><gm-field name="email" type="email" [label]="t('field.email')" autocomplete="email" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('password.getMail') }}</button></form> }
      @else { <p>{{ t('password.byPhone') }}</p><form class="stack" (submit)="ask($event)"><gm-field name="phone" type="tel" [label]="t('field.whatsapp')" [required]="true" /><gm-problem [text]="problem()" /><button class="btn" [disabled]="busy()">{{ t('password.getCode') }}</button></form> }
      <div class="row between"><a class="link" routerLink="/connexion"><gm-icon name="back" />{{ t('password.login') }}</a>@if (market.config.phoneCodes) { <button type="button" class="link plain" (click)="byMail.set(!byMail())">{{ byMail() ? t('password.usePhone') : t('password.useMail') }}</button> }</div> }</gm-door>`,
})
export class PasswordPage extends AuthPage {
  protected readonly sent = signal<PhoneCodeSent | null>(null);
  protected readonly again = signal(0);
  protected phone = '';
  protected readonly byMail = signal(!this.market.config.phoneCodes);
  protected readonly mailed = signal(false);

  protected ask(e: Event) {
    this.phone = this.fields(e)['phone'] ?? '';
    this.resend();
  }
  protected resend() {
    void this.act(async () => {
      const sent = await this.api.post<PhoneCodeSent>('/auth/market/phone-code', { phone: this.phone, purpose: 'RESET' });
      this.again.set(Date.now() + sent.resendInSeconds * 1000);
      this.sent.set(sent);
    }, true);
  }
  protected back() {
    this.sent.set(null);
    this.problem.set(null);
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
