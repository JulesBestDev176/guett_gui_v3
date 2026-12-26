import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { environment } from '../../../../environments/environment';
import { TextField } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-login',
  imports: [RouterLink, AuthFrame, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame [title]="tr('pages.login.welcomeBack')" [subtitle]="tr('pages.login.intro')" [centered]="true">
      <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submit()" novalidate>
        <gg-text-field fieldId="id" [label]="tr('common.phoneOrEmail')" icon="user" autocomplete="username" inputmode="email" [value]="identifier()" (valueChange)="identifier.set($event); idError.set(null)" [error]="idError()" (left)="touchId()" />
        <gg-text-field fieldId="pw" [label]="tr('common.password')" icon="lock" type="password" autocomplete="current-password" [value]="password()" (valueChange)="password.set($event); pwError.set(null)" [error]="pwError()" (left)="touchPw()" />
        <a routerLink="/mot-de-passe-oublie" class="btn btn-ghost -my-1.5 self-end">{{ tr('pages.login.forgot') }}</a>
        @if (serverError()) { <div class="alert alert-bad" role="alert">{{ serverError() }}</div> }
        <button class="btn btn-primary" [disabled]="busy() || !canSubmit()">{{ busy() ? tr('pages.login.signingIn') : tr('common.signIn') }}</button>
      </form>

      @if (demo) {
        <div class="mt-6">
          <p class="hint text-center">{{ tr('pages.login.demo') }} <b class="text-ink">demo1234</b></p>
          <div class="mt-3 flex flex-wrap justify-center gap-2">
            @for (u of demoUsers; track u.id) {
              <button type="button" class="chip" (click)="identifier.set(u.id); password.set('demo1234'); idError.set(null); pwError.set(null); submit()">{{ u.name }} · {{ u.role }}</button>
            }
          </div>
        </div>
      }
      <p footer>{{ tr('pages.login.noAccount') }} <a routerLink="/inscription" class="inline-block py-3 font-bold text-brand-text no-underline">{{ tr('pages.login.signUp') }}</a></p>
    </gg-auth-frame>
  `,
})
export class LoginPage {
  protected readonly tr = tr;
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly identifier = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly idError = signal<string | null>(null);
  protected readonly pwError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly demo = environment.mockApi;
  protected readonly demoUsers = [
    { id: 'moussa@demo.sn', name: 'Moussa', role: 'admin' },
    { id: 'awa@demo.sn', name: 'Awa', role: 'gérante' },
    { id: 'khady@demo.sn', name: 'Khady', role: 'lecture' },
  ];

  protected readonly canSubmit = computed(() => !!this.identifier().trim() && !!this.password());

  touchId() {
    if (!this.identifier().trim()) {
      this.idError.set(tr('common.required'));
    }
  }

  touchPw() {
    if (!this.password()) {
      this.pwError.set(tr('common.required'));
    }
  }

  async submit() {
    // Valider avant envoi
    if (!this.identifier().trim()) { this.idError.set(tr('common.required')); }
    if (!this.password()) { this.pwError.set(tr('common.required')); }
    if (!this.canSubmit()) return;

    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.session.login(this.identifier().trim(), this.password());
      await this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('retour') ?? '/');
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        this.serverError.set(tr('pages.login.tooMany'));
      } else if (e instanceof ApiError && e.offline) {
        this.serverError.set(tr('pages.login.noInternet'));
      } else {
        this.serverError.set(tr('pages.login.wrong'));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
