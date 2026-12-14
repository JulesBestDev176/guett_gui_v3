import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../../../core/api/api';
import { LabelPipe } from '../../../core/i18n/i18n';
import { environment } from '../../../../environments/environment';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-forgot',
  imports: [FormsModule, RouterLink, AuthFrame, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Mot de passe oublié" subtitle="Recevez par e-mail un lien sécurisé pour choisir un nouveau mot de passe.">
      @if (sent() && demo) {
        <p class="alert alert-info">{{ 'auth' | label: 'demoResetSent' }}</p>
      } @else if (sent()) {
        <p class="alert alert-good">{{ 'auth' | label: 'emailResetSent' }}</p>
      } @else {
        <form class="flex flex-col gap-4" (ngSubmit)="submit()">
          <div><label class="label" for="email">{{ 'auth' | label: 'emailLabel' }}</label><input id="email" class="field" name="email" type="email" autocomplete="email" [(ngModel)]="email" required /></div>
          @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
          <button class="btn btn-primary" [disabled]="busy() || !email">{{ busy() ? 'Envoi…' : 'Envoyer' }}</button>
        </form>
      }
      <a routerLink="/connexion" class="btn btn-ghost mt-6 self-center">Retour à la connexion</a>
    </gg-auth-frame>
  `,
})
export class ForgotPage {
  private readonly api = inject(Api);
  protected readonly demo = environment.mockApi;
  protected email = '';
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post('/auth/forgot-password', { email: this.email });
      this.sent.set(true);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.busy.set(false);
    }
  }
}
