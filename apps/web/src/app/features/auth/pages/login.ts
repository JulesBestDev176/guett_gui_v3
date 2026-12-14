import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { environment } from '../../../../environments/environment';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-login',
  imports: [FormsModule, RouterLink, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Bon retour" subtitle="Connectez-vous pour retrouver votre élevage.">
      <form class="flex flex-col gap-4" (ngSubmit)="submit()">
        <div>
          <label class="label" for="id">Téléphone ou e-mail</label>
          <input id="id" class="field" name="identifier" [(ngModel)]="identifier" autocomplete="username" inputmode="email" required [attr.aria-invalid]="!!error()" />
        </div>
        <div>
          <label class="label" for="pw">Mot de passe</label>
          <div class="relative">
            <input id="pw" class="field pr-24" name="password" [(ngModel)]="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" required [attr.aria-invalid]="!!error()" />
            <button type="button" class="btn btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold" (click)="show.set(!show())">{{ show() ? 'Masquer' : 'Afficher' }}</button>
          </div>
        </div>
        @if (error()) { <p class="alert alert-bad" role="alert">{{ error() }}</p> }
        <button class="btn btn-primary mt-2" [disabled]="busy() || !identifier || !password">{{ busy() ? 'Connexion…' : 'Se connecter' }}</button>
        <a routerLink="/mot-de-passe-oublie" class="btn btn-ghost self-center">Mot de passe oublié ?</a>
      </form>
      @if (demo) {
        <div class="card mt-6 text-[15px]">
          <p class="font-semibold">Mode démo</p>
          <p class="hint mt-1">Les données sont fictives et restent sur ce téléphone. Mot de passe : <b class="text-ink">demo1234</b></p>
          <div class="mt-3 flex flex-wrap gap-2">
            @for (u of demoUsers; track u.id) {
              <button type="button" class="chip" (click)="identifier = u.id; password = 'demo1234'; submit()">{{ u.name }} · {{ u.role }}</button>
            }
          </div>
        </div>
      }
      <p class="mt-auto pt-8 text-center text-[15px] text-text">Pas encore de compte ? <a routerLink="/inscription" class="font-semibold text-brand-text">Créer mon élevage</a></p>
    </gg-auth-frame>
  `,
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected identifier = '';
  protected password = '';
  protected readonly show = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly demo = environment.mockApi;
  protected readonly demoUsers = [
    { id: 'moussa@demo.sn', name: 'Moussa', role: 'admin' },
    { id: 'awa@demo.sn', name: 'Awa', role: 'gérante' },
    { id: 'khady@demo.sn', name: 'Khady', role: 'lecture' },
  ];

  async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.session.login(this.identifier.trim(), this.password);
      await this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('retour') ?? '/');
    } catch (e) {
      this.error.set(e instanceof ApiError && e.status === 429 ? 'Trop d’essais. Réessayez dans quelques minutes.' : e instanceof ApiError && e.offline ? 'Pas de connexion internet.' : 'Identifiant ou mot de passe incorrect.');
    } finally {
      this.busy.set(false);
    }
  }
}
