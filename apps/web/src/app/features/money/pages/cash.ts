import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CashContributionInput, CashSummary, Member } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, DateField, Icon, MoneyField, PageHeader, SelectField, Sheet, StateView, TextField } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-cash',
  imports: [RouterLink, Art, DateField, Icon, MoneyField, PageHeader, Pager, SelectField, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Caisse" backTo="/argent" />
    <div class="page">
      @if (q.data(); as cash) {
        @if (cash.opening; as opening) {
          <section class="hero">
            @if ((cash.balanceMinor ?? 0) < 0) { <span class="hero-tag hero-tag-late">Solde négatif, à vérifier</span> }
            <gg-art name="safe" [size]="74" class="hero-art" />
            <p class="hero-label">Espèces en caisse</p>
            <p class="hero-value !text-[34px]">{{ fmt.money(cash.balanceMinor) }}</p>
            <p class="hero-sub">{{ fmt.money(opening.amountMinor) }} comptés<br />le {{ fmt.day(opening.date, { relative: false }) }}</p>
          </section>
          @if (session.canWrite()) {
            <div class="actions">
              <button type="button" class="action" (click)="startContribution()"><span class="tile"><gg-icon name="plus" [size]="21" /></span>Apport</button>
              <a routerLink="/argent/depense" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>Dépense</a>
            </div>
          }
          <dl class="facts">
            <div><dt>Apports des associés</dt><dd>{{ fmt.money(cash.contributedMinor) }}</dd></div>
            <div><dt>Payé de leur poche</dt><dd>{{ fmt.money(cash.personalSpentMinor) }}</dd></div>
          </dl>
          <h2 class="section-title">Mouvements</h2>
          <div class="card-flush">
            @for (entry of cash.movements; track entry.id) {
              <div class="row">
                <span class="tile"><gg-icon [name]="entry.amountMinor > 0 ? 'cash' : 'box'" [size]="21" /></span>
                <span class="row-main"><span class="row-title block">{{ entry.label }}</span><span class="row-sub block">{{ fmt.day(entry.date, { relative: false }) }}</span></span>
                <span class="shrink-0 text-right tnum"><b class="block" [class.text-good]="entry.amountMinor > 0">{{ entry.amountMinor > 0 ? '+' : '' }}{{ fmt.amount(entry.amountMinor) }}</b><span class="row-sub">reste {{ fmt.amount(entry.balanceMinor) }}</span></span>
              </div>
            } @empty { <p class="p-4 text-detail">Aucun mouvement depuis le comptage.</p> }
          </div>
          <gg-pager [page]="movementPage" [hasNext]="cash.hasNext" [busy]="q.isPending()" />
        } @else {
          <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
            <span class="tile"><gg-icon name="scale" [size]="22" /></span>
            <span><b class="block text-[17px]">Compter la caisse</b><span class="block text-[14px] text-mint">Comptez les espèces que vous avez maintenant.</span></span>
          </section>
          @if (session.canWrite()) {
            <gg-money-field class="mt-4" label="Montant compté" fieldId="cash-opening" [(value)]="amount" hint="Les opérations déjà saisies sont comprises dans ce montant." />
            <button type="button" class="btn btn-primary mt-4 w-full" [disabled]="amountMinor() === null || opening.isPending()" (click)="saveOpening()">Enregistrer {{ amountMinor() === null ? 'le montant' : fmt.money(amountMinor()) }}</button>
          }
          <dl class="facts"><div><dt>Payé de la poche des associés</dt><dd>{{ fmt.money(cash.personalSpentMinor) }}</dd></div></dl>
        }
      } @else if (q.isError()) {
        <gg-state kind="error" message="Impossible de charger la caisse."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [(open)]="showContribution" title="Ajouter un apport">
      <p class="hint mb-3">Un associé met des espèces dans la caisse.</p>
      <gg-money-field label="Montant versé" fieldId="contribution-amount" [(value)]="contributionAmount" />
      <gg-select-field class="mt-3" label="Associé" icon="users" fieldId="contribution-member" placeholder="Choisir un associé" [options]="memberOptions()" [(value)]="memberId" />
      @if (members.isError()) { <button type="button" class="btn btn-outline mt-2" (click)="members.refetch()">Réessayer de charger les associés</button> }
      <gg-date-field class="mt-3" label="Versé le" [(value)]="contributionDate" [max]="fmt.today()" />
      @if (q.data()?.opening; as opening) {
        @if (contributionDate() && contributionDate() < opening.date) { <p class="hint mt-1.5 px-1">Cet apport précède le comptage : le solde de la caisse ne change pas.</p> }
      }
      <gg-text-field class="mt-3" label="Note, facultatif" icon="edit" [(value)]="contributionNote" [maxlength]="1000" />
      <button type="button" class="btn btn-primary mt-5" [disabled]="!memberId() || !contributionDate() || !contributionMinor() || contribution.isPending()" (click)="saveContribution()">Ajouter {{ fmt.money(contributionMinor() ?? 0) }}</button>
    </gg-sheet>
  `,
})
export class CashPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly movementPage = signal(1);
  protected readonly q = query<CashSummary & { hasNext: boolean }>(() => ['cash'], () => '/money/cash', () => ({ page: this.movementPage() }));
  protected readonly amount = signal('');
  protected readonly amountMinor = computed(() => this.fmt.parseMoney(this.amount()));
  protected readonly showContribution = signal(false);
  protected readonly memberId = signal('');
  protected readonly contributionAmount = signal('');
  protected readonly contributionDate = signal('');
  protected readonly contributionNote = signal('');
  protected readonly contributionMinor = computed(() => this.fmt.parseMoney(this.contributionAmount()));
  protected readonly members = query<Member[]>(() => ['members'], () => this.showContribution() ? '/members' : null);
  protected readonly memberOptions = computed(() => (this.members.data() ?? []).filter((m) => m.status === 'ACTIVE').map((m) => ({ value: m.userId, label: m.fullName })));
  protected readonly contribution = command((api, input: CashContributionInput) => api.post('/money/cash/contributions', input), {
    success: () => 'Apport ajouté à la caisse',
  });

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
