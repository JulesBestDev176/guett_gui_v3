import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { registerInput, type CountryProfile } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { AuthFrame } from './auth-frame';

@Component({
  selector: 'gg-register',
  imports: [FormsModule, RouterLink, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Créer mon élevage" subtitle="Vous serez administrateur et pourrez inviter vos associés.">
      <form class="flex flex-col gap-4" (ngSubmit)="submit()">
        <div><label class="label" for="farm">Nom de l’élevage</label><input id="farm" class="field" name="farm" [(ngModel)]="farmName" required maxlength="80" /></div>
        <div><label class="label" for="name">Votre nom</label><input id="name" class="field" name="name" [(ngModel)]="fullName" autocomplete="name" required /></div>
        <div>
          <label class="label" for="country">Pays</label>
          <select id="country" class="field" name="country" [(ngModel)]="countryCode">
            @for (c of countries.data() ?? []; track c.countryCode) { <option [value]="c.countryCode">{{ c.name }} · {{ c.currency.displaySymbol }}</option> }
          </select>
          <p class="hint mt-1 px-1">Fixe la devise, le fuseau et les moyens de paiement proposés.</p>
        </div>
        <div><label class="label" for="id">Téléphone ou e-mail</label><input id="id" class="field" name="id" [(ngModel)]="identifier" autocomplete="username" required [placeholder]="example()" /></div>
        <div><label class="label" for="pw">Mot de passe</label><input id="pw" class="field" name="pw" type="password" [(ngModel)]="password" autocomplete="new-password" required minlength="8" /><p class="hint mt-1 px-1">8 caractères au moins.</p></div>
        <label class="flex min-h-11 items-start gap-3 text-[15px] text-text">
          <input type="checkbox" class="mt-1 size-5 accent-[#c2410c]" name="terms" [(ngModel)]="acceptTerms" />
          <span>J’accepte les conditions d’utilisation et la politique de confidentialité.</span>
        </label>
        @for (e of errors(); track e) { <p class="error-text" role="alert">{{ e }}</p> }
        <button class="btn btn-primary mt-2" [disabled]="busy()">{{ busy() ? 'Création…' : 'Créer mon élevage' }}</button>
      </form>
      <p class="mt-auto pt-8 text-center text-[15px] text-text">Déjà un compte ? <a routerLink="/connexion" class="font-semibold text-action">Se connecter</a></p>
    </gg-auth-frame>
  `,
})
export class RegisterPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly countries = injectQuery(() => ({ queryKey: ['countries'], queryFn: () => this.api.get<CountryProfile[]>('/countries') }));
  protected farmName = '';
  protected fullName = '';
  protected countryCode = 'SN';
  protected identifier = '';
  protected password = '';
  protected acceptTerms = false;
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);

  example() {
    return this.countries.data()?.find((c) => c.countryCode === this.countryCode)?.phoneExample ?? '';
  }

  async submit() {
    const parsed = registerInput.safeParse({ farmName: this.farmName, fullName: this.fullName, countryCode: this.countryCode, identifier: this.identifier, password: this.password, acceptTerms: this.acceptTerms || undefined });
    if (!parsed.success) {
      this.errors.set([...new Set(parsed.error.issues.map((i) => i.message))]);
      return;
    }
    this.busy.set(true);
    this.errors.set([]);
    try {
      const r = await this.api.post<{ accessToken: string }>('/auth/register', parsed.data);
      await this.session.adopt(r.accessToken);
      await this.router.navigateByUrl('/parametres');
    } catch (e) {
      this.errors.set([e instanceof ApiError ? e.message : 'Erreur inattendue']);
    } finally {
      this.busy.set(false);
    }
  }
}
