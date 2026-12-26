import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { isSupportedCountry, parsePhoneNumberFromString } from 'libphonenumber-js';
import { registerInput, type CountryProfile } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { SelectField, TextField } from '../../../shared/ui';
import { AuthFrame } from './auth-frame';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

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
  if (!v) return tr('common.required');
  // E-mail
  if (v.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? null : tr('common.invalidEmail');
  }
  // Téléphone
  if (isSupportedCountry(countryCode)) {
    const parsed = parsePhoneNumberFromString(v, countryCode as never);
    if (parsed?.isValid()) return null;
  }
  // Tentative internationale (+XX…)
  const intl = parsePhoneNumberFromString(v);
  if (intl?.isValid()) return null;
  return tr('pages.register.invalidPhone');
}

@Component({
  selector: 'gg-register',
  imports: [RouterLink, AuthFrame, SelectField, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-auth-frame [title]="tr('pages.register.title')" [subtitle]="tr('pages.register.intro')" backTo="/bienvenue">
      <form class="flex flex-col gap-3" (submit)="$event.preventDefault(); submit()" novalidate>
        <h2 class="px-1 text-[15px] font-bold text-brand-text">{{ tr('pages.register.yourFarm') }}</h2>
        <gg-text-field fieldId="farm" [label]="tr('common.farmName')" icon="house" autocomplete="organization" [maxlength]="80" [(value)]="farmName" (left)="touch('farm')" [error]="touched()['farm'] && !farmName().trim() ? tr('pages.register.farmRequired') : null" />
        <gg-select-field fieldId="country" [label]="tr('pages.register.country')" icon="flag" [options]="countryOptions()" [value]="countryCode()" (valueChange)="countryCode.set($event); identifierError.set(null)" />

        <h2 class="mt-2 px-1 text-[15px] font-bold text-brand-text">{{ tr('pages.register.yourAccount') }}</h2>
        <gg-text-field fieldId="name" [label]="tr('common.yourName')" icon="user" autocomplete="name" [maxlength]="120" [(value)]="fullName" (left)="touch('name')" [error]="touched()['name'] && !fullName().trim() ? tr('pages.register.nameRequired') : null" />
        <gg-text-field fieldId="id" [label]="tr('common.phoneOrEmail')" icon="phone" autocomplete="username" inputmode="email" [value]="identifier()" (valueChange)="identifier.set($event); identifierError.set(null)" (left)="blurIdentifier()" [error]="identifierError()" [hint]="phoneExample() ? tr('pages.register.example', { phoneExample: phoneExample() }) : null" />
        <gg-text-field fieldId="pw" [label]="tr('common.password')" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [value]="password()" (valueChange)="password.set($event); passwordError.set(null)" (left)="touch('pw')" [error]="passwordError()" [hint]="password() ? strengthLabel() : tr('pages.register.eightChars')" />
        @if (password()) {
          <div class="-mt-1 flex gap-1 px-1" aria-hidden="true">
            @for (i of [0, 1, 2, 3]; track i) { <span class="h-1.5 flex-1 rounded-full transition-colors" [class]="i < strength() ? strengthColor() : 'bg-line-strong'"></span> }
          </div>
        }
        <gg-text-field fieldId="confirm-pw" [label]="tr('pages.register.confirmPassword')" [toggleName]="tr('common.confirmation')" icon="lock" type="password" autocomplete="new-password" [maxlength]="200" [(value)]="confirmPassword" (left)="touch('confirm')" [error]="touched()['confirm'] && confirmPassword() && password() !== confirmPassword() ? tr('pages.register.mismatch') : null" />

        <label class="flex min-h-11 cursor-pointer items-start gap-3 px-1 pt-2 text-[14.5px] text-text">
          <input type="checkbox" class="mt-0.5 size-5 shrink-0 accent-brand" [checked]="acceptTerms()" (change)="acceptTerms.set($any($event.target).checked); touch('terms')" [attr.aria-invalid]="touched()['terms'] && !acceptTerms() ? 'true' : null" />
          <span>{{ tr('pages.register.accept') }}</span>
        </label>
        @if (touched()['terms'] && !acceptTerms()) { <p class="error-text !mt-0" role="alert">{{ tr('pages.register.mustAccept') }}</p> }

        @if (serverError()) { <div class="alert alert-bad" role="alert">{{ serverError() }}</div> }
        <button class="btn btn-primary mt-1" [disabled]="busy() || !canSubmit()">{{ busy() ? tr('pages.register.creating') : tr('common.createFarm') }}</button>
      </form>
      <p footer>{{ tr('pages.register.hasAccount') }} <a routerLink="/connexion" class="inline-block py-3 font-bold text-brand-text no-underline">{{ tr('common.signIn') }}</a></p>
    </gg-auth-frame>
  `,
})
export class RegisterPage {
  protected readonly tr = tr;
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly countries = injectQuery(() => ({
    queryKey: ['countries'],
    queryFn: () => this.api.get<CountryProfile[]>('/countries'),
  }));

  protected readonly farmName = signal('');
  protected readonly fullName = signal('');
  protected readonly countryCode = signal('SN');
  protected readonly identifier = signal('');
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
  protected readonly acceptTerms = signal(false);

  protected readonly busy = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly identifierError = signal<string | null>(null);
  protected readonly passwordError = signal<string | null>(null);

  /** Champs ayant reçu le focus puis perdu (blur). */
  protected readonly touched = signal<Record<string, boolean>>({});

  protected readonly countryOptions = computed(() => (this.countries.data() ?? []).map((c) => ({ value: c.countryCode, label: serverText(c.name) })));
  protected readonly strength = computed(() => passwordStrength(this.password()));
  protected readonly strengthColor = computed(() => ['bg-bad', 'bg-bad', 'bg-soon', 'bg-income', 'bg-good'][this.strength()] ?? 'bg-good');
  protected readonly strengthLabel = computed(() => {
    const s = this.strength();
    if (s <= 1) return tr('pages.register.veryWeak');
    if (s === 2) return tr('pages.register.weak');
    return s === 3 ? tr('pages.register.fair') : tr('pages.register.strong');
  });

  protected readonly canSubmit = computed(() =>
    !!this.farmName().trim() &&
    !!this.fullName().trim() &&
    !!this.identifier().trim() &&
    this.strength() >= 1 &&
    this.password() === this.confirmPassword() &&
    this.acceptTerms());

  protected readonly phoneExample = computed(() => {
    const country = this.countries.data()?.find((c) => c.countryCode === this.countryCode());
    if (!country || !isSupportedCountry(country.countryCode)) return '';
    return parsePhoneNumberFromString(country.phoneExample ?? '', country.countryCode as never)?.formatInternational() ?? '';
  });

  touch(field: string) {
    this.touched.update((t) => ({ ...t, [field]: true }));
  }

  blurIdentifier() {
    this.touch('id');
    if (!this.identifier().trim()) {
      this.identifierError.set(tr('common.required'));
      return;
    }
    const err = validateIdentifier(this.identifier(), this.countryCode());
    this.identifierError.set(err);
  }

  async submit() {
    // Marquer tous les champs comme touchés pour afficher toutes les erreurs
    this.touched.set({ farm: true, name: true, id: true, pw: true, confirm: true, terms: true });

    // Valider l'identifiant
    const idErr = validateIdentifier(this.identifier(), this.countryCode());
    this.identifierError.set(idErr);

    // Valider le mot de passe
    if (this.password().length < 8) {
      this.passwordError.set(tr('pages.register.passwordShort'));
    }

    if (!this.canSubmit() || idErr || this.password().length < 8) return;

    // Normaliser le téléphone en E.164 si ce n'est pas un e-mail
    let identifier = this.identifier().trim();
    if (!identifier.includes('@') && isSupportedCountry(this.countryCode())) {
      const parsed = parsePhoneNumberFromString(identifier, this.countryCode() as never);
      if (parsed?.isValid()) identifier = parsed.number;
    }

    const parsed = registerInput.safeParse({
      farmName: this.farmName(),
      fullName: this.fullName(),
      countryCode: this.countryCode(),
      identifier,
      password: this.password(),
      acceptTerms: true,
    });

    if (!parsed.success) {
      this.serverError.set(parsed.error.issues.map((i) => serverText(i.message)).join(' · '));
      return;
    }

    this.busy.set(true);
    this.serverError.set(null);
    try {
      const r = await this.api.post<{ accessToken: string }>('/auth/register', parsed.data);
      await this.session.adopt(r.accessToken);
      await this.router.navigateByUrl('/parametres');
    } catch (e) {
      this.serverError.set(e instanceof ApiError ? e.message : tr('common.unexpectedRetry'));
    } finally {
      this.busy.set(false);
    }
  }
}
