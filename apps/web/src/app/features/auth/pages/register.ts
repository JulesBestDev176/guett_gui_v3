import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { isSupportedCountry, parsePhoneNumberFromString } from 'libphonenumber-js';
import { registerInput, type CountryProfile } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { AuthFrame } from './auth-frame';

/** Évalue la force d'un mot de passe : 0 (vide) → 4 (fort). */
function passwordStrength(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, score);
}

/** Renvoie null si l'identifiant semble valide, ou un message d'erreur. */
function validateIdentifier(value: string, countryCode: string): string | null {
  const v = value.trim();
  if (!v) return 'Ce champ est requis.';
  // E-mail
  if (v.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : 'Adresse e-mail invalide.';
  }
  // Téléphone
  if (isSupportedCountry(countryCode)) {
    const parsed = parsePhoneNumberFromString(v, countryCode as never);
    if (parsed?.isValid()) return null;
  }
  // Tentative internationale (+XX…)
  const intl = parsePhoneNumberFromString(v);
  if (intl?.isValid()) return null;
  return 'Téléphone invalide. Utilisez le format international (+221 77 …) ou une adresse e-mail.';
}

@Component({
  selector: 'gg-register',
  imports: [FormsModule, RouterLink, AuthFrame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame title="Créer mon élevage" subtitle="Vous serez administrateur et pourrez inviter vos associés.">
      <form class="flex flex-col gap-5" (ngSubmit)="submit()" novalidate>

        <!-- Nom de l'élevage -->
        <div>
          <label class="label" for="farm">Nom de l'élevage</label>
          <input id="farm" class="field" name="farm"
            [(ngModel)]="farmName"
            (blur)="touch('farm')"
            maxlength="80"
            autocomplete="organization"
            [attr.aria-invalid]="touched['farm'] && !farmName.trim() ? 'true' : null"
            [attr.aria-describedby]="touched['farm'] && !farmName.trim() ? 'farm-err' : null" />
          @if (touched['farm'] && !farmName.trim()) {
            <p id="farm-err" class="error-text" role="alert">Le nom de l'élevage est requis.</p>
          }
        </div>

        <!-- Nom complet -->
        <div>
          <label class="label" for="name">Votre nom</label>
          <input id="name" class="field" name="name"
            [(ngModel)]="fullName"
            (blur)="touch('name')"
            autocomplete="name"
            maxlength="120"
            [attr.aria-invalid]="touched['name'] && !fullName.trim() ? 'true' : null"
            [attr.aria-describedby]="touched['name'] && !fullName.trim() ? 'name-err' : null" />
          @if (touched['name'] && !fullName.trim()) {
            <p id="name-err" class="error-text" role="alert">Votre nom est requis.</p>
          }
        </div>

        <!-- Pays -->
        <div>
          <label class="label" for="country">Pays</label>
          <select id="country" class="field" name="country" [(ngModel)]="countryCode" (ngModelChange)="touch('id'); identifierError.set(null)">
            @for (c of countries.data() ?? []; track c.countryCode) {
              <option [value]="c.countryCode">{{ c.name }} · {{ c.currency.displaySymbol }}</option>
            }
          </select>
          <p class="hint mt-1 px-1">Fixe la devise, le fuseau horaire et les moyens de paiement proposés.</p>
        </div>

        <!-- Téléphone ou e-mail -->
        <div>
          <label class="label" for="id">Téléphone ou e-mail</label>
          <input id="id" class="field" name="id"
            [(ngModel)]="identifier"
            (blur)="blurIdentifier()"
            (ngModelChange)="identifierError.set(null)"
            autocomplete="username"
            inputmode="email"
            [placeholder]="phonePlaceholder()"
            [attr.aria-invalid]="identifierError() ? 'true' : null"
            [attr.aria-describedby]="identifierError() ? 'id-err' : null" />
          @if (identifierError()) {
            <p id="id-err" class="error-text" role="alert">{{ identifierError() }}</p>
          } @else {
            <p class="hint mt-1 px-1">Ex. : {{ phonePlaceholder() }} ou votre@email.com</p>
          }
        </div>

        <!-- Mot de passe -->
        <div>
          <label class="label" for="pw">Mot de passe</label>
          <div class="relative">
            <input id="pw" class="field pr-24" name="pw"
              [type]="showPw() ? 'text' : 'password'"
              [(ngModel)]="password"
              (blur)="touch('pw')"
              (ngModelChange)="passwordError.set(null)"
              autocomplete="new-password"
              maxlength="200"
              [attr.aria-invalid]="passwordError() ? 'true' : null"
              [attr.aria-describedby]="'pw-hint' + (passwordError() ? ' pw-err' : '')" />
            <button type="button"
              class="btn btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold"
              [attr.aria-label]="showPw() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
              (click)="showPw.set(!showPw())">
              {{ showPw() ? 'Masquer' : 'Afficher' }}
            </button>
          </div>
          <!-- Jauge de force -->
          @if (password) {
            <div class="mt-2 flex gap-1" aria-hidden="true">
              @for (i of [0,1,2,3]; track i) {
                <span class="h-1.5 flex-1 rounded-full transition-colors"
                  [class]="i < strength() ? strengthColor() : 'bg-line-strong'"></span>
              }
            </div>
            <p id="pw-hint" class="hint mt-1 px-1">{{ strengthLabel() }}</p>
          } @else {
            <p id="pw-hint" class="hint mt-1 px-1">8 caractères minimum.</p>
          }
          @if (passwordError()) {
            <p id="pw-err" class="error-text" role="alert">{{ passwordError() }}</p>
          }
        </div>

        <!-- Confirmation mot de passe -->
        <div>
          <label class="label" for="confirm-pw">Confirmer le mot de passe</label>
          <div class="relative">
            <input id="confirm-pw" class="field pr-24" name="confirm-pw"
              [type]="showPwConfirm() ? 'text' : 'password'"
              [(ngModel)]="confirmPassword"
              (blur)="touch('confirm')"
              autocomplete="new-password"
              maxlength="200"
              [attr.aria-invalid]="touched['confirm'] && confirmPassword && password !== confirmPassword ? 'true' : null"
              [attr.aria-describedby]="touched['confirm'] && confirmPassword && password !== confirmPassword ? 'confirm-err' : null" />
            <button type="button"
              class="btn btn-ghost absolute right-1 top-1 rounded-xl text-[15px] font-semibold"
              [attr.aria-label]="showPwConfirm() ? 'Masquer la confirmation' : 'Afficher la confirmation'"
              (click)="showPwConfirm.set(!showPwConfirm())">
              {{ showPwConfirm() ? 'Masquer' : 'Afficher' }}
            </button>
          </div>
          @if (touched['confirm'] && confirmPassword && password !== confirmPassword) {
            <p id="confirm-err" class="error-text" role="alert">Les deux mots de passe ne correspondent pas.</p>
          }
        </div>

        <!-- CGU -->
        <label class="flex min-h-11 cursor-pointer items-start gap-3 text-[15px] text-text"
          [class.text-bad]="touched['terms'] && !acceptTerms">
          <input type="checkbox" class="mt-0.5 size-5 shrink-0 accent-brand" name="terms"
            [(ngModel)]="acceptTerms"
            (change)="touch('terms')"
            [attr.aria-invalid]="touched['terms'] && !acceptTerms ? 'true' : null" />
          <span>J'accepte les <a href="#" class="font-semibold text-brand-text">conditions d'utilisation</a> et la <a href="#" class="font-semibold text-brand-text">politique de confidentialité</a>.</span>
        </label>
        @if (touched['terms'] && !acceptTerms) {
          <p class="error-text -mt-3" role="alert">Vous devez accepter les conditions pour continuer.</p>
        }

        <!-- Erreur serveur -->
        @if (serverError()) {
          <div class="alert alert-bad" role="alert">{{ serverError() }}</div>
        }

        <button class="btn btn-primary mt-1" [disabled]="busy() || !canSubmit">
          {{ busy() ? 'Création en cours…' : 'Créer mon élevage' }}
        </button>
      </form>

      <p class="mt-auto pt-8 text-center text-[15px] text-text">
        Déjà un compte ? <a routerLink="/connexion" class="font-semibold text-brand-text">Se connecter</a>
      </p>
    </gg-auth-frame>
  `,
})
export class RegisterPage {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly countries = injectQuery(() => ({
    queryKey: ['countries'],
    queryFn: () => this.api.get<CountryProfile[]>('/countries'),
  }));

  protected farmName = '';
  protected fullName = '';
  protected countryCode = 'SN';
  protected identifier = '';
  protected password = '';
  protected confirmPassword = '';
  protected acceptTerms = false;

  protected readonly showPw = signal(false);
  protected readonly showPwConfirm = signal(false);
  protected readonly busy = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly identifierError = signal<string | null>(null);
  protected readonly passwordError = signal<string | null>(null);

  /** Champs ayant reçu le focus puis perdu (blur). */
  protected readonly touched: Record<string, boolean> = {
    farm: false, name: false, id: false, pw: false, confirm: false, terms: false,
  };

  // `password` est lié par ngModel (pas un signal) : un computed() resterait figé sur sa première lecture.
  protected strength(): number {
    return passwordStrength(this.password);
  }
  protected strengthColor(): string {
    const s = this.strength();
    if (s <= 1) return 'bg-bad';
    if (s === 2) return 'bg-soon';
    if (s === 3) return 'bg-income';
    return 'bg-good';
  }
  protected strengthLabel(): string {
    const s = this.strength();
    if (s <= 1) return 'Très faible — ajoutez des chiffres, majuscules ou symboles.';
    if (s === 2) return 'Faible — allongez le mot de passe.';
    if (s === 3) return 'Correct.';
    return 'Fort.';
  }

  protected get canSubmit(): boolean {
    return !!this.farmName.trim() &&
      !!this.fullName.trim() &&
      !!this.identifier.trim() &&
      this.strength() >= 1 &&
      this.password === this.confirmPassword &&
      !!this.confirmPassword &&
      this.acceptTerms;
  }

  protected phonePlaceholder(): string {
    const country = this.countries.data()?.find((c) => c.countryCode === this.countryCode);
    if (!country) return '';
    if (!isSupportedCountry(country.countryCode)) return '';
    return parsePhoneNumberFromString(country.phoneExample ?? '', country.countryCode as never)
      ?.formatInternational() ?? '';
  }

  touch(field: string) {
    this.touched[field] = true;
  }

  blurIdentifier() {
    this.touch('id');
    if (!this.identifier.trim()) {
      this.identifierError.set('Ce champ est requis.');
      return;
    }
    const err = validateIdentifier(this.identifier, this.countryCode);
    this.identifierError.set(err);
  }

  async submit() {
    // Marquer tous les champs comme touchés pour afficher toutes les erreurs
    Object.keys(this.touched).forEach((k) => (this.touched[k] = true));

    // Valider l'identifiant
    const idErr = validateIdentifier(this.identifier, this.countryCode);
    this.identifierError.set(idErr);

    // Valider le mot de passe
    if (this.password.length < 8) {
      this.passwordError.set('Le mot de passe doit contenir au moins 8 caractères.');
    }

    if (!this.canSubmit || idErr || this.password.length < 8) return;

    // Normaliser le téléphone en E.164 si ce n'est pas un e-mail
    let identifier = this.identifier.trim();
    if (!identifier.includes('@') && isSupportedCountry(this.countryCode)) {
      const parsed = parsePhoneNumberFromString(identifier, this.countryCode as never);
      if (parsed?.isValid()) identifier = parsed.number;
    }

    const parsed = registerInput.safeParse({
      farmName: this.farmName,
      fullName: this.fullName,
      countryCode: this.countryCode,
      identifier,
      password: this.password,
      acceptTerms: true,
    });

    if (!parsed.success) {
      this.serverError.set(parsed.error.issues.map((i) => i.message).join(' · '));
      return;
    }

    this.busy.set(true);
    this.serverError.set(null);
    try {
      const r = await this.api.post<{ accessToken: string }>('/auth/register', parsed.data);
      await this.session.adopt(r.accessToken);
      await this.router.navigateByUrl('/parametres');
    } catch (e) {
      this.serverError.set(e instanceof ApiError ? e.message : 'Erreur inattendue. Réessayez.');
    } finally {
      this.busy.set(false);
    }
  }
}
