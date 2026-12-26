import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { resetPasswordInput } from '@guettgui/contracts';
import { environment } from '../../../../environments/environment';
import { Api, ApiError } from '../../../core/api/api';
import { LabelPipe } from '../../../core/i18n/i18n';
import { TextField } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-reset-password',
  imports: [RouterLink, LabelPipe, AuthFrame, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame [title]="'auth' | label: 'resetTitle'" subtitle="8 caractères au moins." [centered]="true" backTo="/connexion">
      @if (done()) {
        <p class="alert alert-good" role="status">{{ 'auth' | label: (demo ? 'demoResetSuccess' : 'resetSuccess') }}</p>
        <a routerLink="/connexion" class="btn btn-primary mt-4">Se connecter</a>
      } @else if (!token) {
        <p class="alert alert-bad" role="alert">{{ 'auth' | label: 'resetInvalid' }}</p>
        <a routerLink="/mot-de-passe-oublie" class="btn btn-ghost mt-3 self-center">Demander un nouveau lien</a>
      } @else {
        <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submit()" novalidate>
          <gg-text-field fieldId="password" label="Mot de passe" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [(value)]="password" />
          <gg-text-field fieldId="confirm-password" [label]="'auth' | label: 'confirmPassword'" toggleName="la confirmation" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [(value)]="confirmPassword" [error]="confirmPassword() && password() !== confirmPassword() ? ('auth' | label: 'passwordMismatch') : null" />
          @if (error()) { <p class="alert alert-bad" role="alert">{{ error() }}</p> }
          <button class="btn btn-primary" [disabled]="busy() || !confirmPassword()">{{ busy() ? 'Enregistrement…' : ('auth' | label: 'resetButton') }}</button>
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
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);

  async submit() {
    if (!this.confirmPassword() || this.password() !== this.confirmPassword()) return;

    const parsed = resetPasswordInput.safeParse({ token: this.token, password: this.password() });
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
