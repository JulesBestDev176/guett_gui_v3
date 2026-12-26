import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PlatformEvent, PlatformFarmDetail, PlatformMember } from '@guettgui/contracts';
import { addedSeatsPrice, renewalPeriod, subscriptionPrice } from '@guettgui/domain';
import { Api, messageOf } from '../core/api';
import { amount, day, endText, EVENTS, moment, months, people, reminder, stateOf, toMajor, toMinor, whatsapp } from '../core/format';
import { Dialog } from '../ui/dialog';

type Panel = 'renew' | 'seats' | 'offer' | 'suspend' | 'cancel' | 'link';
const ROLES = { ADMIN: 'Administrateur', MANAGER: 'Gérant', VIEWER: 'Lecture seule' };

@Component({
  selector: 'ga-farm',
  imports: [RouterLink, Dialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/elevages" class="hint font-semibold">Retour aux élevages</a>
    @if (loadError()) { <p class="error mt-4" role="alert">{{ loadError() }}</p> }
    @if (farm(); as f) {
      <div class="mt-2 flex flex-wrap items-center gap-3"><h1>{{ f.name }}</h1><span class="badge" [class]="state().badge">{{ state().label }}</span></div>
      <p class="hint mt-1">Inscrit le {{ moment(f.createdAt) }}, dernière connexion : {{ moment(f.lastSeenAt) }}</p>
      @if (done()) { <p class="mt-4 rounded-xl bg-tint px-4 py-2.5 font-semibold text-deep" role="status">{{ done() }}</p> }

      <div class="mt-5 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section class="card">
          <h2>Abonnement</h2>
          <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt class="text-text">Fin</dt><dd class="num font-semibold">{{ end(f.subscription) }}</dd>
            @if (f.subscription.state === 'GRACE' || f.subscription.state === 'EXPIRED') { <dt class="text-text">Saisies bloquées</dt><dd class="num font-semibold">{{ day(f.subscription.locksOn) }}</dd> }
            <dt class="text-text">Places</dt><dd class="num font-semibold">{{ f.subscription.seatsUsed }} {{ f.subscription.seats === null ? 'comptes, sans limite' : 'sur ' + f.subscription.seats }}</dd>
            @if (f.suspendReason) { <dt class="text-text">Motif de suspension</dt><dd class="font-semibold">{{ f.suspendReason }}</dd> }
          </dl>
          <div class="mt-5 flex flex-wrap gap-2">
            <button type="button" class="btn btn-main" (click)="openRenew(f)">Renouveler</button>
            @if (f.subscription.seats !== null) { <button type="button" class="btn" (click)="openSeats(f)">Changer les places</button> }
            @if (f.subscription.kind !== 'FREE') { <button type="button" class="btn" (click)="open('offer')">Offrir</button> }
            @if (f.subscription.state === 'SUSPENDED') { <button type="button" class="btn" [disabled]="busy()" (click)="act('resume', {}, 'Accès rétabli.')">Rétablir l’accès</button> }
            @else { <button type="button" class="btn btn-bad" (click)="open('suspend')">Suspendre</button> }
          </div>
          @if (error() && !panel()) { <p class="error mt-3" role="alert">{{ error() }}</p> }
        </section>
        <section class="card">
          <h2>Responsable</h2>
          @if (f.owner; as o) {
            <p class="mt-3 font-semibold">{{ o.name }}</p>
            <p class="num">{{ o.phone ?? o.email }}</p>
            @if (o.phone) { <a class="btn mt-4" [href]="remind(f)" target="_blank" rel="noopener">Écrire sur WhatsApp</a> }
            @else { <a class="btn mt-4" [href]="'mailto:' + o.email">Écrire un e-mail</a> }
          } @else { <p class="hint mt-3">Aucun administrateur actif.</p> }
        </section>
      </div>

      <h2 class="mb-3 mt-8">Collaborateurs</h2>
      <div class="card overflow-x-auto !p-0">
        <table class="table">
          <thead><tr><th>Nom</th><th>Contact</th><th>Rôle</th><th>Dernière connexion</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (m of f.members; track m.userId) {
              <tr>
                <td class="font-semibold">{{ m.fullName }}</td><td class="num">{{ m.phone ?? m.email }}</td>
                <td>{{ roles[m.role] }}{{ m.status === 'DISABLED' ? ', désactivé' : '' }}</td><td class="hint num">{{ moment(m.lastSeenAt) }}</td>
                <td class="text-right">@if (m.status === 'ACTIVE') { <button type="button" class="btn whitespace-nowrap" (click)="openLink(m)">Nouveau mot de passe</button> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <h2 class="mb-3 mt-8">Historique</h2>
      <div class="card overflow-x-auto !p-0">
        <table class="table">
          <thead><tr><th>Date</th><th>Opération</th><th>Montant</th><th>Par</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            @for (e of f.events; track e.id) {
              <tr [class.opacity-60]="e.cancelledAt">
                <td class="num whitespace-nowrap">{{ moment(e.at) }}</td>
                <td><span class="font-semibold" [class.line-through]="e.cancelledAt">{{ labels[e.type] }}</span><br /><span class="hint">{{ describe(e) }}</span>
                  @if (e.cancelledAt) { <br /><span class="hint">Annulé le {{ moment(e.cancelledAt) }} par {{ e.cancelledBy?.name }} : {{ e.cancelReason }}</span> }</td>
                <td class="num whitespace-nowrap">@if (e.amountMinor !== null && e.currency) { {{ amount(e.amountMinor, e.currency) }}@if (e.methodLabel) { <br /><span class="hint">{{ e.methodLabel }}{{ e.reference ? ', ' + e.reference : '' }}</span> } }</td>
                <td>{{ e.by.name }}</td>
                <td class="text-right">@if (e.cancellable) { <button type="button" class="btn btn-bad" (click)="openCancel(e)">Annuler</button> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (panel() === 'renew') {
        <ga-dialog heading="Renouveler" (closed)="close()">
          <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); submitRenew(f, method.value, reference.value, paidOn.value, note.value)">
            <div role="group" aria-label="Durée"><span class="label">Durée</span>
              <div class="flex flex-wrap gap-2">@for (d of f.durations; track d.months) { <button type="button" class="chip" [attr.aria-pressed]="chosenMonths() === d.months" (click)="chosenMonths.set(d.months); override.set(null)">{{ months(d.months) }}{{ d.discountPercent ? ', −' + d.discountPercent + ' %' : '' }}</button> }</div></div>
            <div><label class="label" for="seats">Collaborateurs</label><input id="seats" class="field num" type="number" min="1" max="500" required [value]="seats()" (input)="seats.set(+$any($event.target).value); override.set(null)" />
              <p class="hint mt-1">{{ people(f.subscription.seatsUsed) }} dans cet élevage aujourd’hui.</p></div>
            <div><label class="label" for="amount">Montant reçu ({{ f.currency.displaySymbol }})</label><input id="amount" class="field num" type="number" min="0" [step]="step(f)" required [value]="amountValue()" (input)="override.set($any($event.target).value)" />
              <p class="hint mt-1">{{ computedMinor() === null ? 'Aucun tarif fixé pour cette devise : saisissez le montant.' : 'Selon votre tarif : ' + amount(computedMinor()!, f.currency) }}</p></div>
            <div class="grid gap-4 sm:grid-cols-2">
              <div><label class="label" for="method">Payé par</label><select #method id="method" class="field" (change)="methodCode.set(method.value)">@for (m of f.paymentMethods; track m.code) { <option [value]="m.code" [selected]="m.code === methodCode()">{{ m.label }}</option> }</select></div>
              <div><label class="label" for="paid">Reçu le</label><input #paidOn id="paid" class="field" type="date" required [value]="f.today" [max]="f.today" /></div>
            </div>
            <div><label class="label" for="ref">Référence{{ needsReference() ? '' : ' (facultatif)' }}</label><input #reference id="ref" class="field" maxlength="120" [required]="needsReference()" /></div>
            <div><label class="label" for="note">Note pour vous (facultatif)</label><input #note id="note" class="field" maxlength="500" /></div>
            <p class="rounded-xl bg-tint px-4 py-3">Du <b>{{ day(period().startsOn) }}</b> au <b>{{ day(period().endsOn) }}</b></p>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="btn btn-main" [disabled]="busy()">Valider le renouvellement</button>
          </form>
        </ga-dialog>
      }
      @if (panel() === 'seats') {
        <ga-dialog heading="Changer les places" (closed)="close()">
          <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); submitSeats(f, method.value, reference.value)">
            <div><label class="label" for="seats">Collaborateurs</label><input id="seats" class="field num" type="number" min="1" max="500" required [value]="seats()" (input)="seats.set(+$any($event.target).value); override.set(null)" />
              <p class="hint mt-1">{{ f.subscription.seats }} places aujourd’hui, {{ f.subscription.seatsUsed }} utilisées.</p></div>
            <div><label class="label" for="amount">Montant reçu ({{ f.currency.displaySymbol }})</label><input id="amount" class="field num" type="number" min="0" [step]="step(f)" required [value]="amountValue()" (input)="override.set($any($event.target).value)" />
              <p class="hint mt-1">Proposé pour les jours restants, à ajuster si besoin.</p></div>
            <div><label class="label" for="method">Payé par</label><select #method id="method" class="field" (change)="methodCode.set(method.value)">@for (m of f.paymentMethods; track m.code) { <option [value]="m.code" [selected]="m.code === methodCode()">{{ m.label }}</option> }</select></div>
            <div><label class="label" for="ref">Référence{{ needsReference() ? '' : ' (facultatif)' }}</label><input #reference id="ref" class="field" maxlength="120" [required]="needsReference() && +amountValue() > 0" /></div>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="btn btn-main" [disabled]="busy()">Enregistrer les places</button>
          </form>
        </ga-dialog>
      }
      @if (panel() === 'offer') {
        <ga-dialog heading="Offrir l’abonnement" (closed)="close()">
          <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); act('offer', note.value.trim() ? { note: note.value.trim() } : {}, 'Abonnement offert.')">
            <p>L’élevage garde tous ses accès, sans date de fin ni limite de places. L’abonnement en cours s’arrête.</p>
            <div><label class="label" for="note">Note pour vous (facultatif)</label><input #note id="note" class="field" maxlength="500" /></div>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="btn btn-main" [disabled]="busy()">Offrir l’abonnement</button>
          </form>
        </ga-dialog>
      }
      @if (panel() === 'suspend' || panel() === 'cancel') {
        <ga-dialog [heading]="panel() === 'suspend' ? 'Suspendre l’accès' : 'Annuler l’opération'" (closed)="close()">
          <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); submitReason(reason.value)">
            <p>{{ panel() === 'suspend' ? 'L’élevage pourra consulter ses données, sans rien saisir, jusqu’à ce que vous rétablissiez l’accès.' : 'L’abonnement reviendra à son état d’avant. La ligne reste dans l’historique.' }}</p>
            <div><label class="label" for="reason">Motif</label><input #reason id="reason" class="field" minlength="3" maxlength="500" required /><p class="hint mt-1">Visible aussi dans le journal de l’élevage.</p></div>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="btn btn-main" [disabled]="busy()">{{ panel() === 'suspend' ? 'Suspendre l’accès' : 'Annuler l’opération' }}</button>
          </form>
        </ga-dialog>
      }
      @if (panel() === 'link' && member(); as m) {
        <ga-dialog heading="Nouveau mot de passe" (closed)="close()">
          @if (link(); as l) {
            <p>Envoyez ce lien à {{ m.fullName }}. Il sert une fois et expire le {{ moment(l.expiresAt) }}.</p>
            <p class="mt-3 break-all rounded-xl bg-canvas p-3 text-[14px]">{{ l.link }}</p>
            <div class="mt-4 flex flex-wrap gap-2">
              <button type="button" class="btn" (click)="copy(l.link)">{{ copied() ? 'Copié' : 'Copier' }}</button>
              @if (m.phone) { <a class="btn btn-main" [href]="linkMessage(m, l.link)" target="_blank" rel="noopener">Envoyer sur WhatsApp</a> }
            </div>
          } @else {
            <p>Vérifiez d’abord que c’est bien {{ m.fullName }} qui vous le demande : ce lien permet d’ouvrir son compte. Sa création est notée dans le journal de l’élevage.</p>
            @if (error()) { <p class="error mt-3" role="alert">{{ error() }}</p> }
            <button type="button" class="btn btn-main mt-4" [disabled]="busy()" (click)="createLink(f, m)">Créer le lien</button>
          }
        </ga-dialog>
      }
    } @else if (!loadError()) { <p class="hint mt-6">Chargement…</p> }
  `,
})
export class FarmPage {
  private readonly api = inject(Api);
  readonly id = input.required<string>();

  protected readonly farm = signal<PlatformFarmDetail | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly panel = signal<Panel | null>(null);
  protected readonly member = signal<PlatformMember | null>(null);
  protected readonly link = signal<{ link: string; expiresAt: string } | null>(null);
  protected readonly copied = signal(false);
  private readonly event = signal<PlatformEvent | null>(null);

  protected readonly chosenMonths = signal(1);
  protected readonly seats = signal(1);
  protected readonly methodCode = signal('');
  /** Montant tapé à la main ; null = montant calculé. */
  protected readonly override = signal<string | null>(null);

  protected readonly state = computed(() => stateOf(this.farm()!.subscription.state));
  protected readonly needsReference = computed(() => this.farm()?.paymentMethods.find((m) => m.code === this.methodCode())?.requiresReference ?? false);
  protected readonly computedMinor = computed(() => {
    const f = this.farm();
    if (!f?.tariff) return null;
    if (this.panel() === 'seats') return addedSeatsPrice(f.tariff, this.seats() - (f.subscription.seats ?? 0), f.subscription.daysLeft ?? 0);
    return subscriptionPrice(f.tariff, this.seats(), this.chosenMonths(), f.durations.find((d) => d.months === this.chosenMonths())?.discountPercent ?? 0);
  });
  protected readonly amountValue = computed(() => {
    const minor = this.computedMinor();
    return this.override() ?? (minor === null ? (this.panel() === 'seats' ? '0' : '') : String(toMajor(minor, this.farm()!.currency)));
  });
  protected readonly period = computed(() => {
    const f = this.farm()!;
    const s = f.subscription;
    return renewalPeriod({ kind: s.kind, endsOn: s.endsOn, suspended: s.state === 'SUSPENDED' }, f.today, this.chosenMonths(), f);
  });

  protected readonly amount = amount;
  protected readonly day = day;
  protected readonly end = endText;
  protected readonly labels = EVENTS;
  protected readonly moment = moment;
  protected readonly months = months;
  protected readonly people = people;
  protected readonly roles = ROLES;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
  }

  protected step(f: PlatformFarmDetail) {
    return 1 / 10 ** f.currency.minorUnits;
  }

  protected describe(e: PlatformEvent): string {
    const parts = [
      e.startsOn && e.endsOn ? `du ${day(e.startsOn)} au ${day(e.endsOn)}` : null,
      e.seats !== null ? people(e.seats) : null,
      e.computedMinor !== null && e.currency && e.computedMinor !== e.amountMinor ? `tarif calculé ${amount(e.computedMinor, e.currency)}` : null,
      e.note,
    ];
    return parts.filter(Boolean).join(', ');
  }

  protected remind(f: PlatformFarmDetail) {
    const text = f.subscription.remind ? reminder(f.name, f.owner!.name, f.subscription) : `Bonjour ${f.owner!.name.split(' ')[0]}, `;
    return whatsapp(f.owner!.phone!, text);
  }

  protected linkMessage(m: PlatformMember, link: string) {
    return whatsapp(m.phone!, `Bonjour ${m.fullName.split(' ')[0]}, voici votre lien pour choisir un nouveau mot de passe Ngunu gui : ${link}`);
  }

  protected open(panel: Panel) {
    this.error.set(null);
    this.done.set(null);
    this.panel.set(panel);
  }
  protected close() {
    this.panel.set(null);
    this.link.set(null);
    this.error.set(null);
  }
  protected openRenew(f: PlatformFarmDetail) {
    this.prepare(f);
    this.chosenMonths.set(f.durations[0]?.months ?? 1);
    this.open('renew');
  }
  protected openSeats(f: PlatformFarmDetail) {
    this.prepare(f);
    this.open('seats');
  }
  protected openCancel(e: PlatformEvent) {
    this.event.set(e);
    this.open('cancel');
  }
  protected openLink(m: PlatformMember) {
    this.member.set(m);
    this.copied.set(false);
    this.open('link');
  }

  protected submitRenew(f: PlatformFarmDetail, methodCode: string, reference: string, paidOn: string, note: string) {
    const body = { months: this.chosenMonths(), seats: this.seats(), amountMinor: toMinor(Number(this.amountValue()), f.currency), methodCode, paidOn, ...text('reference', reference), ...text('note', note) };
    return this.act('renewals', body, `Abonnement renouvelé jusqu’au ${day(this.period().endsOn)}.`);
  }
  protected submitSeats(f: PlatformFarmDetail, methodCode: string, reference: string) {
    const amountMinor = toMinor(Number(this.amountValue()), f.currency);
    return this.act('seats', { seats: this.seats(), amountMinor, ...(amountMinor > 0 ? { methodCode, paidOn: f.today, ...text('reference', reference) } : {}) }, 'Places enregistrées.');
  }
  protected submitReason(reason: string) {
    return this.panel() === 'suspend' ? this.act('suspend', { reason }, 'Accès suspendu.') : this.act(`events/${this.event()!.id}/cancel`, { reason }, 'Opération annulée.');
  }

  protected async act(path: string, body: object, message: string) {
    const f = this.farm()!;
    await this.run(async () => {
      this.farm.set(await this.api.post<PlatformFarmDetail>(`/platform/farms/${f.id}/${path}`, { version: f.meta.version, ...body }));
      this.close();
      this.done.set(message);
    });
  }

  protected async createLink(f: PlatformFarmDetail, m: PlatformMember) {
    await this.run(async () => {
      this.link.set(await this.api.post(`/platform/farms/${f.id}/members/${m.userId}/password-link`));
      this.farm.set(await this.api.get<PlatformFarmDetail>(`/platform/farms/${f.id}`));
    });
  }

  protected async copy(value: string) {
    await navigator.clipboard.writeText(value);
    this.copied.set(true);
  }

  private prepare(f: PlatformFarmDetail) {
    this.seats.set(Math.max(f.subscription.seats ?? 0, f.subscription.seatsUsed, 1));
    this.methodCode.set(f.paymentMethods[0]?.code ?? '');
    this.override.set(null);
  }

  private async load(id: string) {
    try {
      this.farm.set(await this.api.get<PlatformFarmDetail>(`/platform/farms/${id}`));
    } catch (e) {
      this.loadError.set(messageOf(e));
    }
  }

  private async run(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
    } catch (e) {
      this.error.set(messageOf(e));
    } finally {
      this.busy.set(false);
    }
  }
}

const text = (key: string, value: string) => (value.trim() ? { [key]: value.trim() } : {});
