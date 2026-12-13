import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../../core/api/api';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-forgot',
  imports: [FormsModule, RouterLink, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Mot de passe oublié" subtitle="Nous envoyons un lien ou un code pour en choisir un nouveau.">
      @if (sent()) {
        <p class="alert alert-good">Si ce compte existe, un message vient d’être envoyé. Pensez aussi à demander à l’administrateur de l’élevage.</p>
      } @else {
        <form class="flex flex-col gap-4" (ngSubmit)="submit()">
          <div><label class="label" for="id">Téléphone ou e-mail</label><input id="id" class="field" name="id" [(ngModel)]="identifier" required /></div>
          <button class="btn btn-primary" [disabled]="!identifier">Envoyer</button>
        </form>
      }
      <a routerLink="/connexion" class="btn btn-ghost mt-6 self-center">Retour à la connexion</a>
    </gg-auth-frame>
  `,
})
export class ForgotPage {
  private readonly api = inject(Api);
  protected identifier = '';
  protected readonly sent = signal(false);
  async submit() {
    // Réponse identique que le compte existe ou non (pas d'énumération).
    await this.api.post('/auth/forgot-password', { identifier: this.identifier }).catch(() => null);
    this.sent.set(true);
  }
}
