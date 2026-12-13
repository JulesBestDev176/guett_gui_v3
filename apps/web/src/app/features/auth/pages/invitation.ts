import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { acceptInvitationInput } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { LabelPipe } from '../../../core/i18n/i18n';
import { StateView } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-invitation',
  imports: [FormsModule, RouterLink, AuthFrame, StateView, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Rejoindre l’élevage">
      @if (info.isPending()) { <gg-state kind="loading" /> }
      @else if (info.isError()) {
        <gg-state title="Lien expiré ou déjà utilisé" message="Demandez un nouveau lien à l’administrateur de l’élevage." icon="link" />
        <a routerLink="/connexion" class="btn btn-ghost mt-6 self-center">Se connecter</a>
      } @else if (info.data(); as i) {
        <p class="alert alert-info mb-4"><span><b>{{ i.invitedBy }}</b> vous invite à <b>{{ i.farmName }}</b> comme <b>{{ 'role' | label: i.role }}</b>.</span></p>
        <form class="flex flex-col gap-4" (ngSubmit)="submit()">
          <div><label class="label" for="name">Votre nom</label><input id="name" class="field" name="name" [(ngModel)]="fullName" required autocomplete="name" /></div>
          <div><label class="label" for="id">Téléphone ou e-mail</label><input id="id" class="field" name="id" [(ngModel)]="identifier" required autocomplete="username" /></div>
          <div><label class="label" for="pw">Mot de passe</label><input id="pw" class="field" name="pw" type="password" [(ngModel)]="password" required minlength="8" autocomplete="new-password" /></div>
          @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
          <button class="btn btn-primary" [disabled]="busy()">Rejoindre</button>
        </form>
      }
    </gg-auth-frame>
  `,
})
export class InvitationPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly token = input.required<string>();
  protected readonly info = injectQuery(() => ({ queryKey: ['invitation', this.token()], queryFn: () => this.api.get<{ farmName: string; role: string; invitedBy: string }>(`/invitations/${this.token()}`), retry: false }));
  protected fullName = '';
  protected identifier = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  async submit() {
    const p = acceptInvitationInput.safeParse({ token: this.token(), fullName: this.fullName, identifier: this.identifier, password: this.password });
    if (!p.success) return this.error.set(p.error.issues[0]?.message ?? 'Données invalides');
    this.busy.set(true);
    try {
      const r = await this.api.post<{ accessToken: string }>('/invitations/accept', p.data);
      await this.session.adopt(r.accessToken);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.busy.set(false);
    }
  }
}
