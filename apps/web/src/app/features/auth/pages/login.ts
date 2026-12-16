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
      <form class="flex flex-col gap-5" (ngSubmit)="submit()" novalidate>

        <!-- Identifiant -->
        <div>
          <label class="label" for="id">Téléphone ou e-mail</label>
          <input id="id" class="field" name="identifier"
            [(ngModel)]="identifier"
            (blur)="touchId()"
            (ngModelChange)="idError.set(null)"
            autocomplete="username"
            inputmode="email"
            [attr.aria-invalid]="idError() ? 'true' : null"
            [attr.aria-describedby]="idError() ? 'id-err' : null" />
          @if (idError()) {
            <p id="id-err" class="error-text" role="alert">{{ idError() }}</p>
          }
        </div>

        <!-- Mot de passe -->
        <div>
          <label class="label" for="pw">Mot de passe</label>
          <div class="relative">
            <input id="pw" class="field pr-24" name="password"
              [(ngModel)]="password"
              [type]="show() ? 'text' : 'password'"
              (blur)="touchPw()"
              (ngModelChange)="pwError.set(null)"
              autocomplete="current-password"
              [attr.aria-invalid]="pwError() ? 'true' : null"
              [attr.aria-describedby]="pwError() ? 'pw-err' : null" />
            <button type="button"
              class="btn btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold"
              [attr.aria-label]="show() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
              (click)="show.set(!show())">
              {{ show() ? 'Masquer' : 'Afficher' }}
            </button>
          </div>
          @if (pwError()) {
            <p id="pw-err" class="error-text" role="alert">{{ pwError() }}</p>
          }
        </div>

        <!-- Erreur serveur -->
        @if (serverError()) {
          <div class="alert alert-bad" role="alert">{{ serverError() }}</div>
        }

        <div class="flex flex-col gap-2 mt-1">
          <button class="btn btn-primary" [disabled]="busy() || !canSubmit">
            {{ busy() ? 'Connexion…' : 'Se connecter' }}
          </button>
          <a routerLink="/mot-de-passe-oublie" class="btn btn-ghost self-center">Mot de passe oublié ?</a>
        </div>
      </form>

      @if (demo) {
        <div class="card mt-6 text-[15px]">
          <p class="font-semibold">Mode démo</p>
          <p class="hint mt-1">Les données sont fictives. Mot de passe : <b class="text-ink">demo1234</b></p>
          <div class="mt-3 flex flex-wrap gap-2">
            @for (u of demoUsers; track u.id) {
              <button type="button" class="chip"
                (click)="identifier = u.id; password = 'demo1234'; idError.set(null); pwError.set(null); submit()">
                {{ u.name }} · {{ u.role }}
              </button>
            }
          </div>
        </div>
      }

      <p class="mt-auto pt-8 text-center text-[15px] text-text">
        Pas encore de compte ? <a routerLink="/inscription" class="font-semibold text-brand-text">Créer mon élevage</a>
      </p>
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
  protected readonly idError = signal<string | null>(null);
  protected readonly pwError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly demo = environment.mockApi;
  protected readonly demoUsers = [
    { id: 'moussa@demo.sn', name: 'Moussa', role: 'admin' },
    { id: 'awa@demo.sn', name: 'Awa', role: 'gérante' },
    { id: 'khady@demo.sn', name: 'Khady', role: 'lecture' },
  ];

  protected get canSubmit(): boolean { return !!this.identifier.trim() && !!this.password; }

  touchId() {
    if (!this.identifier.trim()) {
      this.idError.set('Ce champ est requis.');
    }
  }

  touchPw() {
    if (!this.password) {
      this.pwError.set('Ce champ est requis.');
    }
  }

  async submit() {
    // Valider avant envoi
    if (!this.identifier.trim()) { this.idError.set('Ce champ est requis.'); }
    if (!this.password) { this.pwError.set('Ce champ est requis.'); }
    if (!this.canSubmit) return;

    this.busy.set(true);
    this.serverError.set(null);
    try {
      await this.session.login(this.identifier.trim(), this.password);
      await this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('retour') ?? '/');
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        this.serverError.set(`Trop d'essais. Réessayez dans quelques minutes.`);
      } else if (e instanceof ApiError && e.offline) {
        this.serverError.set('Pas de connexion internet.');
      } else {
        this.serverError.set('Identifiant ou mot de passe incorrect.');
      }
    } finally {
      this.busy.set(false);
    }
  }
}
