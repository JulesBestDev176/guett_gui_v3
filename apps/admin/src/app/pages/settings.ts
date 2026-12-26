import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { CurrencyInfo, PlatformSettings } from '@guettgui/contracts';
import { subscriptionPrice } from '@guettgui/domain';
import { Api, messageOf } from '../core/api';
import { amount, moment, months, people, toMajor, toMinor } from '../core/format';

interface TariffRow { currency: CurrencyInfo; base: string; perSeat: string }
interface DurationRow { months: number; discount: string }

@Component({
  selector: 'ga-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Tarifs et réglages</h1>
    @if (saved(); as s) {
      <p class="hint mt-1">Modifié le {{ moment(s.meta.updatedAt) }} par {{ s.meta.updatedBy.name }}. Un nouveau tarif ne change pas les abonnements déjà payés.</p>
      <form class="mt-6 flex flex-col gap-4" (submit)="$event.preventDefault(); save(s, trial.value, grace.value, remind.value, info.value, phone.value)">
        <section class="card">
          <h2>Prix par mois</h2>
          @for (t of tariffs(); track t.currency.code; let i = $index) {
            <div class="mt-4 flex flex-wrap items-end gap-3">
              <div class="min-w-40 flex-1"><label class="label" [for]="'base-' + i">Prix de base ({{ t.currency.displaySymbol }})</label><input [id]="'base-' + i" class="field num" type="number" min="0" [step]="step(t.currency)" required [value]="t.base" (input)="editTariff(i, { base: $any($event.target).value })" /></div>
              <div class="min-w-40 flex-1"><label class="label" [for]="'seat-' + i">Par collaborateur ({{ t.currency.displaySymbol }})</label><input [id]="'seat-' + i" class="field num" type="number" min="0" [step]="step(t.currency)" required [value]="t.perSeat" (input)="editTariff(i, { perSeat: $any($event.target).value })" /></div>
              <button type="button" class="btn btn-bad" (click)="tariffs.set(without(tariffs(), i))">Retirer {{ t.currency.code }}</button>
            </div>
          } @empty { <p class="hint mt-3">Aucun prix fixé : les éleveurs voient une invitation à vous demander le tarif.</p> }
          @if (otherCurrencies().length) {
            <div class="mt-4 flex flex-wrap gap-2">
              <label class="sr-only" for="currency">Devise à ajouter</label>
              <select #currency id="currency" class="field !w-auto">@for (c of otherCurrencies(); track c.code) { <option [value]="c.code" [selected]="c.code === preferred()">{{ c.code }} ({{ c.displaySymbol }})</option> }</select>
              <button type="button" class="btn" (click)="addTariff(currency.value)">Ajouter un prix dans cette devise</button>
            </div>
          }
        </section>

        <section class="card">
          <h2>Durées proposées</h2>
          <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            @for (d of durations(); track d.months; let i = $index) {
              <div>
                <label class="label" [for]="'dur-' + i">{{ months(d.months) }}, remise en %</label>
                <div class="flex gap-2"><input [id]="'dur-' + i" class="field num" type="number" min="0" max="90" required [value]="d.discount" (input)="editDuration(i, $any($event.target).value)" />
                  <button type="button" class="btn btn-bad" [attr.aria-label]="'Retirer ' + months(d.months)" [disabled]="durations().length === 1" (click)="durations.set(without(durations(), i))">Retirer</button></div>
              </div>
            }
          </div>
          <div class="mt-4 flex items-center gap-2"><label class="sr-only" for="newdur">Nombre de mois à ajouter</label><input #newdur id="newdur" class="field num !w-24" type="number" min="1" max="36" placeholder="Mois" /><button type="button" class="btn" (click)="addDuration(+newdur.value); newdur.value = ''">Ajouter une durée</button></div>
        </section>

        @if (preview().length) {
          <section class="card overflow-x-auto">
            <h2>Ce que paiera un élevage</h2>
            <table class="table num mt-2">
              <thead><tr><th>Collaborateurs</th>@for (d of durations(); track d.months) { <th>{{ months(d.months) }}</th> }</tr></thead>
              <tbody>@for (row of preview(); track row.seats) { <tr><td>{{ people(row.seats) }}</td>@for (p of row.prices; track $index) { <td class="whitespace-nowrap font-semibold">{{ p }}</td> }</tr> }</tbody>
            </table>
          </section>
        }

        <section class="card">
          <h2>Essai et rappels</h2>
          <div class="mt-3 grid gap-4 sm:grid-cols-3">
            <div><label class="label" for="trial">Essai gratuit (jours)</label><input #trial id="trial" class="field num" type="number" min="1" max="365" required [value]="s.trialDays" /><p class="hint mt-1">Pour les prochains inscrits.</p></div>
            <div><label class="label" for="grace">Délai après la fin (jours)</label><input #grace id="grace" class="field num" type="number" min="0" max="60" required [value]="s.graceDays" /><p class="hint mt-1">Avant le blocage des saisies.</p></div>
            <div><label class="label" for="remind">Rappel avant la fin (jours)</label><input #remind id="remind" class="field num" type="number" min="1" max="60" required [value]="s.reminderDays" /></div>
          </div>
        </section>

        <section class="card">
          <h2>Ce que voient les éleveurs pour payer</h2>
          <div class="mt-3 grid gap-4 sm:grid-cols-2">
            <div><label class="label" for="info">Comment payer</label><textarea #info id="info" class="field" rows="3" maxlength="500" placeholder="Wave ou Orange Money au 77 …, au nom de …" [value]="s.paymentInfo"></textarea></div>
            <div><label class="label" for="phone">Votre numéro WhatsApp</label><input #phone id="phone" class="field num" type="tel" pattern="\\+[1-9][0-9]{6,14}" title="Numéro avec l’indicatif, sans espace" [value]="s.contactPhone ?? ''" /><p class="hint mt-1">Avec l’indicatif du pays, sans espace. Le bouton « Demander le renouvellement » y écrit.</p></div>
          </div>
        </section>

        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        @if (done()) { <p class="rounded-xl bg-tint px-4 py-2.5 font-semibold text-deep" role="status">Réglages enregistrés.</p> }
        <button class="btn btn-main self-start" [disabled]="busy()">Enregistrer les réglages</button>
      </form>
    } @else if (error()) { <p class="error mt-6" role="alert">{{ error() }}</p> }
    @else { <p class="hint mt-6">Chargement…</p> }
  `,
})
export class SettingsPage {
  private readonly api = inject(Api);
  protected readonly saved = signal<PlatformSettings | null>(null);
  protected readonly tariffs = signal<TariffRow[]>([]);
  protected readonly durations = signal<DurationRow[]>([]);
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Devise du compte connecté, proposée en premier. */
  protected readonly preferred = signal('');
  protected readonly otherCurrencies = computed(() => (this.saved()?.currencies ?? []).filter((c) => !this.tariffs().some((t) => t.currency.code === c.code)));
  protected readonly preview = computed(() => {
    const t = this.tariffs()[0];
    if (!t) return [];
    const tariff = { baseMinor: toMinor(Number(t.base), t.currency), perSeatMinor: toMinor(Number(t.perSeat), t.currency) };
    return [1, 2, 3, 5, 10].map((seats) => ({ seats, prices: this.durations().map((d) => amount(subscriptionPrice(tariff, seats, d.months, Number(d.discount)), t.currency)) }));
  });
  protected readonly moment = moment;
  protected readonly months = months;
  protected readonly people = people;

  constructor() {
    void this.load();
  }

  protected step(c: CurrencyInfo) {
    return 1 / 10 ** c.minorUnits;
  }
  protected without<T>(list: T[], index: number): T[] {
    return list.filter((_, i) => i !== index);
  }
  protected editTariff(index: number, patch: Partial<TariffRow>) {
    this.tariffs.update((list) => list.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }
  protected editDuration(index: number, discount: string) {
    this.durations.update((list) => list.map((d, i) => (i === index ? { ...d, discount } : d)));
  }
  protected addTariff(code: string) {
    const currency = this.saved()!.currencies.find((c) => c.code === code);
    if (currency) this.tariffs.update((list) => [...list, { currency, base: '0', perSeat: '0' }]);
  }
  protected addDuration(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 36 || this.durations().some((d) => d.months === n)) return;
    this.durations.update((list) => [...list, { months: n, discount: '0' }].sort((a, b) => a.months - b.months));
  }

  protected async save(s: PlatformSettings, trial: string, grace: string, remind: string, info: string, phone: string) {
    this.busy.set(true);
    this.done.set(false);
    this.error.set(null);
    try {
      this.show(await this.api.put<PlatformSettings>('/platform/settings', {
        trialDays: Number(trial), graceDays: Number(grace), reminderDays: Number(remind), paymentInfo: info.trim(), contactPhone: phone.trim() || null,
        durations: this.durations().map((d) => ({ months: d.months, discountPercent: Number(d.discount) })),
        tariffs: this.tariffs().map((t) => ({ currencyCode: t.currency.code, baseMinor: toMinor(Number(t.base), t.currency), perSeatMinor: toMinor(Number(t.perSeat), t.currency) })),
      }, s.meta.version));
      this.done.set(true);
    } catch (e) {
      this.error.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }

  private async load() {
    try {
      const [settings, me] = await Promise.all([this.api.get<PlatformSettings>('/platform/settings'), this.api.get<{ farm: { currency: CurrencyInfo } }>('/me')]);
      this.preferred.set(me.farm.currency.code);
      this.show(settings);
    } catch (e) {
      this.error.set(messageOf(e));
    }
  }

  private show(s: PlatformSettings) {
    this.saved.set(s);
    this.tariffs.set(s.tariffs.map((t) => ({ currency: t.currency, base: String(toMajor(t.baseMinor, t.currency)), perSeat: String(toMajor(t.perSeatMinor, t.currency)) })));
    this.durations.set(s.durations.map((d) => ({ months: d.months, discount: String(d.discountPercent) })));
  }
}
