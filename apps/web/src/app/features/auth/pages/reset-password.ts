import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { resetPasswordInput } from '@guettgui/contracts';
import { environment } from '../../../../environments/environment';
import { Api, ApiError } from '../../../core/api/api';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-reset-password',
  imports: [FormsModule, RouterLink, LabelPipe, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame [title]="'auth' | label: 'resetTitle'">
      @if (done()) {
        <p class="alert alert-good">{{ 'auth' | label: (demo ? 'demoResetSuccess' : 'resetSuccess') }}</p>
        <a routerLink="/connexion" class="btn btn-primary mt-6">Se connecter</a>
      } @else if (!token) {
        <p class="alert alert-bad" role="alert">{{ 'auth' | label: 'resetInvalid' }}</p>
        <a routerLink="/mot-de-passe-oublie" class="btn btn-ghost mt-6 self-center">Demander un nouveau lien</a>
      } @else {
        <form class="flex flex-col gap-4" (ngSubmit)="submit()">
          <div>
            <label class="label" for="password">Mot de passe</label>
            <div class="relative">
              <input id="password" class="field pr-24" name="password" [type]="showPassword() ? 'text' : 'password'" [(ngModel)]="password" autocomplete="new-password" required minlength="8" maxlength="200" />
              <button type="button" class="btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold" [attr.aria-label]="'auth' | label: (showPassword() ? 'hidePasswordAccessible' : 'showPasswordAccessible')" (click)="showPassword.set(!showPassword())">{{ 'auth' | label: (showPassword() ? 'hidePassword' : 'showPassword') }}</button>
            </div>
          </div>
          <div>
            <label class="label" for="confirm-password">{{ 'auth' | label: 'confirmPassword' }}</label>
            <div class="relative">
              <input id="confirm-password" class="field pr-24" name="confirm-password" [type]="showPasswordConfirmation() ? 'text' : 'password'" [(ngModel)]="confirmPassword" autocomplete="new-password" required minlength="8" maxlength="200" [attr.aria-invalid]="!!confirmPassword && password !== confirmPassword" />
              <button type="button" class="btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold" [attr.aria-label]="'auth' | label: (showPasswordConfirmation() ? 'hidePasswordConfirmationAccessible' : 'showPasswordConfirmationAccessible')" (click)="showPasswordConfirmation.set(!showPasswordConfirmation())">{{ 'auth' | label: (showPasswordConfirmation() ? 'hidePassword' : 'showPassword') }}</button>
            </div>
            @if (confirmPassword && password !== confirmPassword) { <p class="error-text mt-1" role="alert">{{ 'auth' | label: 'passwordMismatch' }}</p> }
          </div>
          @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
          <button class="btn btn-primary" [disabled]="busy() || !confirmPassword">{{ busy() ? 'Enregistrement…' : ('auth' | label: 'resetButton') }}</button>
        </form>
      }
    </gg-auth-frame>
  `,
})
export class ResetPasswordPage {
  private readonly api = inject(Api);
  private readonly i18n = inject(TranslocoService);
  protected readonly demo = environment.mockApi;
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';
  protected password = '';
  protected confirmPassword = '';
  protected readonly showPassword = signal(false);
  protected readonly showPasswordConfirmation = signal(false);
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);

  async submit() {
    if (!this.confirmPassword || this.password !== this.confirmPassword) return;

    const parsed = resetPasswordInput.safeParse({ token: this.token, password: this.password });
    if (!parsed.success) {
      this.error.set(parsed.error.issues[0]?.message ?? 'Données invalides');
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post('/auth/reset-password', parsed.data);
      this.done.set(true);
    } catch (error) {
      this.error.set(error instanceof ApiError && error.status === 410
        ? this.i18n.translate('auth.resetInvalid')
        : error instanceof ApiError ? error.message : 'Erreur inattendue');
    } finally {
      this.busy.set(false);
    }
  }
}
