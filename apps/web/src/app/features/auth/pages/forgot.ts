import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../../../core/api/api';
import { environment } from '../../../../environments/environment';
import { TextField } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

@Component({
  selector: 'gg-forgot',
  imports: [RouterLink, AuthFrame, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Mot de passe oublié" subtitle="Recevez un lien par e-mail pour en choisir un nouveau." [centered]="true" backTo="/connexion">
      @if (sent() && demo) {
        <div class="alert alert-info" role="status">Mode démo : aucun e-mail n’est envoyé.</div>
      } @else if (sent()) {
        <div class="alert alert-good" role="status"><span><b class="block">E-mail envoyé</b>Regardez votre boîte de réception, et les indésirables. Le lien est valable 1 heure.</span></div>
      } @else {
        <form class="flex flex-col gap-3.5" (submit)="$event.preventDefault(); submit()" novalidate>
          <gg-text-field fieldId="email" label="Adresse e-mail" icon="user" type="email" autocomplete="email" inputmode="email" [value]="email()" (valueChange)="email.set($event); emailError.set(null)" [error]="emailError()" (left)="touchEmail()" />
          @if (serverError()) { <div class="alert alert-bad" role="alert">{{ serverError() }}</div> }
          <button class="btn btn-primary" [disabled]="busy() || !canSubmit()">{{ busy() ? 'Envoi…' : 'Envoyer le lien' }}</button>
        </form>
      }
      <a routerLink="/connexion" class="btn btn-ghost mt-2 self-center">Retour à la connexion</a>
    </gg-auth-frame>
  `,
})
export class ForgotPage {
  private readonly api = inject(Api);
  protected readonly demo = environment.mockApi;
  protected readonly email = signal('');
  protected readonly sent = signal(false);
  protected readonly busy = signal(false);
  protected readonly emailError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);

  protected readonly canSubmit = computed(() => EMAIL_RE.test(this.email().trim()));

  touchEmail() {
    const v = this.email().trim();
    if (!v) {
      this.emailError.set('Ce champ est requis.');
    } else if (!EMAIL_RE.test(v)) {
      this.emailError.set('Adresse e-mail invalide.');
    }
  }

  async submit() {
    this.touchEmail();
    if (!this.canSubmit()) return;

    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.api.post('/auth/forgot-password', { email: this.email().trim().toLowerCase() });
      this.sent.set(true);
    } catch (e) {
      this.serverError.set(e instanceof ApiError ? e.message : 'Erreur inattendue. Réessayez.');
    } finally {
      this.busy.set(false);
    }
  }
}
