import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../../../core/api/api';
import { environment } from '../../../../environments/environment';
import { AuthFrame } from './auth-frame';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

@Component({
  selector: 'gg-forgot',
  imports: [FormsModule, RouterLink, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Mot de passe oublié" subtitle="Recevez par e-mail un lien sécurisé pour choisir un nouveau mot de passe.">
      @if (sent() && demo) {
        <div class="alert alert-info">Lien simulé en mode démo — consultez Mailpit sur <b>localhost:8025</b>.</div>
      } @else if (sent()) {
        <div class="alert alert-good" role="status">
          <p class="font-semibold">E-mail envoyé !</p>
          <p class="mt-1 text-[14px]">Vérifiez votre boîte de réception (et vos spams). Le lien est valable 1 heure.</p>
        </div>
      } @else {
        <form class="flex flex-col gap-5" (ngSubmit)="submit()" novalidate>
          <div>
            <label class="label" for="email">Adresse e-mail</label>
            <input id="email" class="field" name="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              [(ngModel)]="email"
              (blur)="touchEmail()"
              (ngModelChange)="emailError.set(null)"
              [attr.aria-invalid]="emailError() ? 'true' : null"
              [attr.aria-describedby]="emailError() ? 'email-err' : null" />
            @if (emailError()) {
              <p id="email-err" class="error-text" role="alert">{{ emailError() }}</p>
            }
          </div>

          @if (serverError()) {
            <div class="alert alert-bad" role="alert">{{ serverError() }}</div>
          }

          <button class="btn btn-primary" [disabled]="busy() || !canSubmit">
            {{ busy() ? 'Envoi…' : 'Envoyer le lien' }}
          </button>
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
  protected readonly emailError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected get canSubmit(): boolean { return EMAIL_RE.test(this.email.trim()); }

  touchEmail() {
    const v = this.email.trim();
    if (!v) {
      this.emailError.set('Ce champ est requis.');
    } else if (!EMAIL_RE.test(v)) {
      this.emailError.set('Adresse e-mail invalide.');
    }
  }

  async submit() {
    this.touchEmail();
    if (!this.canSubmit) return;

    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.api.post('/auth/forgot-password', { email: this.email.trim().toLowerCase() });
      this.sent.set(true);
    } catch (e) {
      this.serverError.set(e instanceof ApiError ? e.message : 'Erreur inattendue. Réessayez.');
    } finally {
      this.busy.set(false);
    }
  }
}
