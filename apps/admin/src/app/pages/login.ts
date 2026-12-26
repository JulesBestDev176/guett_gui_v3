import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { messageOf } from '../core/api';
import { Session } from '../core/session';

@Component({
  selector: 'ga-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center p-6">
      <img src="logo.webp" width="900" height="314" alt="Ngunu gui" class="mx-auto h-auto w-56" />
      <form class="card mt-6 flex flex-col gap-4" (submit)="$event.preventDefault(); submit(id.value, pw.value)">
        <div><h1 class="!text-[21px]">Tableau de bord</h1><p class="hint mt-1">Connectez-vous avec votre compte Ngunu gui.</p></div>
        <div><label class="label" for="id">Téléphone ou e-mail</label><input #id id="id" class="field" autocomplete="username" required /></div>
        <div><label class="label" for="pw">Mot de passe</label><input #pw id="pw" class="field" type="password" autocomplete="current-password" required /></div>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="btn btn-main" [disabled]="busy()">{{ busy() ? 'Connexion…' : 'Se connecter' }}</button>
      </form>
    </main>
  `,
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(identifier: string, password: string) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.session.login(identifier.trim(), password);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }
}
