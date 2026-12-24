import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CashContributionInput, CashSummary, Member } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { PageHeader, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-cash',
  imports: [Pager, FormsModule, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Caisse" backTo="/argent" />
    <div class="page">
      @if (q.data(); as cash) {
        @if (cash.opening; as opening) {
          <section class="hero" [class.hero-neutral]="(cash.balanceMinor ?? 0) < 0">
            <p class="hero-label">Espèces en caisse</p>
            <p class="hero-value mt-1">{{ fmt.money(cash.balanceMinor) }}</p>
            <p class="hint">Solde d’ouverture {{ fmt.money(opening.amountMinor) }} · {{ fmt.day(opening.date, { relative: false }) }}</p>
          </section>
          <section class="card mt-3">
            <h2 class="font-semibold">Investissements des associés</h2>
            <p class="hint mt-1">Apports en espèces depuis l’ouverture</p>
            <p class="tnum mt-1">{{ fmt.money(cash.contributedMinor) }}</p>
            @if (session.canWrite()) {
              @if (showContribution()) {
                <form class="mt-3" (ngSubmit)="saveContribution()">
                  <label for="contribution-member" class="label">Associé</label>
                  <select id="contribution-member" class="field" name="member" [(ngModel)]="memberId" required>
                    <option value="" disabled>Choisir un associé</option>
                    @for (member of members.data(); track member.userId) {
                      @if (member.status === 'ACTIVE') {
                        <option [value]="member.userId">{{ member.fullName }}</option>
                      }
                    }
                  </select>
                  @if (members.isError()) {
                    <button type="button" class="btn btn-outline mt-2" (click)="members.refetch()">Réessayer de charger les associés</button>
                  }
                  <label for="contribution-date" class="label mt-3">Date du versement</label>
                  <input id="contribution-date" class="field min-w-0 max-w-full" type="date" name="date"
                    [(ngModel)]="contributionDate" [max]="fmt.today()" required />
                  @if (contributionDate() && contributionDate() < opening.date) {
                    <p class="hint mt-1">Cet apport précède l’ouverture. Le solde de caisse restera identique.</p>
                  }
                  <label for="contribution-amount" class="label mt-3">Montant ({{ fmt.currency().displaySymbol }})</label>
                  <input id="contribution-amount" class="field" name="amount" [(ngModel)]="contributionAmount"
                    [attr.inputmode]="fmt.currency().minorUnits ? 'decimal' : 'numeric'" required />
                  <label for="contribution-note" class="label mt-3">Note (facultative)</label>
                  <input id="contribution-note" class="field" name="note" [(ngModel)]="contributionNote" maxlength="1000" />
                  <div class="mt-3 flex flex-wrap gap-2">
                    <button type="submit" class="btn btn-primary" [disabled]="!memberId() || !contributionDate() || contributionDate() > fmt.today() || !contributionMinor() || contribution.isPending()">Enregistrer</button>
                    <button type="button" class="btn btn-outline" [disabled]="contribution.isPending()" (click)="showContribution.set(false)">Annuler</button>
                  </div>
                </form>
              } @else {
                <button type="button" class="btn btn-outline mt-3" (click)="startContribution()">Ajouter un apport</button>
              }
            }
          </section>
          <h2 class="section-title">Mouvements de caisse</h2>
          <div class="card-flush">
            @for (entry of cash.movements; track entry.id) {
              <div class="row">
                <span class="row-main"><span class="row-title block">{{ entry.label }}</span><span class="row-sub">{{ fmt.day(entry.date, { relative: false }) }}</span></span>
                <span class="text-right tnum"><b class="block">{{ entry.amountMinor > 0 ? '+' : '' }}{{ fmt.money(entry.amountMinor) }}</b><span class="row-sub">Solde {{ fmt.money(entry.balanceMinor) }}</span></span>
              </div>
            } @empty { <p class="p-4 text-detail">Aucun mouvement depuis le comptage.</p> }
          </div>
          <gg-pager [page]="movementPage" [hasNext]="cash.hasNext" [busy]="q.isPending()" />
        } @else {
          <section class="card">
            <h2 class="font-semibold">Compter les espèces en caisse</h2>
            <p class="hint mt-1">Compte les espèces disponibles maintenant. Les opérations déjà saisies sont comprises dans ce montant.</p>
            @if (session.canWrite()) {
              <label for="cash-opening" class="label mt-4">Montant compté ({{ fmt.currency().displaySymbol }})</label>
              <input id="cash-opening" class="field" [attr.inputmode]="fmt.currency().minorUnits ? 'decimal' : 'numeric'"
                [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
              <button type="button" class="btn btn-primary mt-3 w-full" [disabled]="amountMinor() === null || opening.isPending()"
                (click)="saveOpening()">Enregistrer le solde d’ouverture</button>
            }
          </section>
        }
        <section class="card mt-3">
          <p class="font-semibold">Dépenses payées sur fonds personnels</p>
          <p class="tnum mt-1">{{ fmt.money(cash.personalSpentMinor) }}</p>
          <p class="hint mt-1">Ces dépenses figurent dans les finances et ne diminuent pas les espèces en caisse.</p>
        </section>
      } @else if (q.isError()) {
        <gg-state kind="error" message="Impossible de charger la caisse."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class CashPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly movementPage = signal(1);
  protected readonly q = query<CashSummary & { hasNext: boolean }>(() => ['cash'], () => '/money/cash', () => ({ page: this.movementPage() }));
  protected readonly amount = signal('');
  protected readonly amountMinor = computed(() => this.parseAmount(this.amount()));
  protected readonly showContribution = signal(false);
  protected readonly memberId = signal('');
  protected readonly contributionAmount = signal('');
  protected readonly contributionDate = signal('');
  protected readonly contributionNote = signal('');
  protected readonly contributionMinor = computed(() => this.parseAmount(this.contributionAmount()));
  protected readonly members = query<Member[]>(() => ['members'], () => this.showContribution() ? '/members' : null);
  protected readonly contribution = command((api, input: CashContributionInput) => api.post('/money/cash/contributions', input), {
    success: () => 'Apport ajouté à la caisse',
  });

  private parseAmount(value: string) {
    const match = /^(\d+)(?:[,.](\d+))?$/.exec(value.trim());
    const digits = this.fmt.currency().minorUnits;
    if (!match || (match[2]?.length ?? 0) > digits) return null;
    const minor = Number(match[1] + (match[2] ?? '').padEnd(digits, '0'));
    return Number.isSafeInteger(minor) && minor <= 2147483647 ? minor : null;
  }

  protected readonly opening = command((api, amountMinor: number) => api.post('/money/cash/opening', { amountMinor }), {
    success: () => 'Solde d’ouverture enregistré',
  });

  protected startContribution() {
    this.contributionDate.set(this.fmt.today());
    this.showContribution.set(true);
  }

  protected saveContribution() {
    const amountMinor = this.contributionMinor();
    const date = this.contributionDate();
    if (!amountMinor || !this.memberId() || !date || date > this.fmt.today() || this.contribution.isPending()) return;
    this.contribution.mutate({ memberId: this.memberId(), date, amountMinor, note: this.contributionNote() }, {
      onSuccess: () => {
        this.movementPage.set(1);
        this.memberId.set('');
        this.contributionAmount.set('');
        this.contributionNote.set('');
        this.showContribution.set(false);
      },
    });
  }

  protected saveOpening() {
    const value = this.amountMinor();
    if (value === null || this.opening.isPending() || this.q.data()?.opening) return;
    this.opening.mutate(value);
  }
}
