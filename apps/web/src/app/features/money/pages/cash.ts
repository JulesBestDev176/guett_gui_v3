import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CashContributionInput, CashSummary, Member } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, DateField, Icon, MoneyField, PageHeader, SelectField, Sheet, StateView, TextField } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-cash',
  imports: [RouterLink, Art, DateField, Icon, MoneyField, PageHeader, Pager, SelectField, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.cash')" backTo="/argent" />
    <div class="page">
      @if (q.data(); as cash) {
        @if (cash.opening; as opening) {
          <section class="hero">
            @if ((cash.balanceMinor ?? 0) < 0) { <span class="hero-tag hero-tag-late">{{ tr('pages.cash.negative') }}</span> }
            <gg-art name="safe" [size]="74" class="hero-art" />
            <p class="hero-label">{{ tr('common.cashInHand') }}</p>
            <p class="hero-value !text-[34px]">{{ fmt.money(cash.balanceMinor) }}</p>
            <p class="hero-sub">{{ tr('pages.cash.counted', { amount: fmt.money(opening.amountMinor) }) }}<br />{{ tr('pages.cash.onDate', { date: fmt.day(opening.date, { relative: false }) }) }}</p>
          </section>
          @if (session.canWrite()) {
            <div class="actions">
              <button type="button" class="action" (click)="startContribution()"><span class="tile"><gg-icon name="plus" [size]="21" /></span>{{ tr('pages.cash.contribution') }}</button>
              <a routerLink="/argent/depense" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>{{ tr('common.expense') }}</a>
            </div>
          }
          <dl class="facts">
            <div><dt>{{ tr('pages.cash.contributions') }}</dt><dd>{{ fmt.money(cash.contributedMinor) }}</dd></div>
            <div><dt>{{ tr('pages.cash.paidByMembers') }}</dt><dd>{{ fmt.money(cash.personalSpentMinor) }}</dd></div>
          </dl>
          <h2 class="section-title">{{ tr('pages.cash.movements') }}</h2>
          <div class="card-flush">
            @for (entry of cash.movements; track entry.id) {
              <div class="row">
                <span class="tile"><gg-icon [name]="entry.amountMinor > 0 ? 'cash' : 'box'" [size]="21" /></span>
                <span class="row-main"><span class="row-title block">{{ serverText(entry.label) }}</span><span class="row-sub block">{{ fmt.day(entry.date, { relative: false }) }}</span></span>
                <span class="shrink-0 text-end tnum"><b class="block" [class.text-good]="entry.amountMinor > 0">{{ entry.amountMinor > 0 ? '+' : '' }}{{ fmt.amount(entry.amountMinor) }}</b><span class="row-sub">{{ tr('pages.cash.remaining', { amount: fmt.amount(entry.balanceMinor) }) }}</span></span>
              </div>
            } @empty { <p class="p-4 text-detail">{{ tr('common.noMovement') }}</p> }
          </div>
          <gg-pager [page]="movementPage" [hasNext]="cash.hasNext" [busy]="q.isPending()" />
        } @else {
          <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
            <span class="tile"><gg-icon name="scale" [size]="22" /></span>
            <span><b class="block text-[17px]">{{ tr('pages.cash.countCash') }}</b><span class="block text-[14px] text-mint">{{ tr('pages.cash.countHint') }}</span></span>
          </section>
          @if (session.canWrite()) {
            <gg-money-field class="mt-4" [label]="tr('pages.cash.countedAmount')" fieldId="cash-opening" [(value)]="amount" [hint]="tr('pages.cash.countNote')" />
            <button type="button" class="btn btn-primary mt-4 w-full" [disabled]="amountMinor() === null || opening.isPending()" (click)="saveOpening()">{{ tr('pages.cash.submitOpening', { amountMinor: amountMinor() === null ? tr('pages.cash.theAmount') : fmt.money(amountMinor()) }) }}</button>
          }
          <dl class="facts"><div><dt>{{ tr('pages.cash.paidByMembersTitle') }}</dt><dd>{{ fmt.money(cash.personalSpentMinor) }}</dd></div></dl>
        }
      } @else if (q.isError()) {
        <gg-state kind="error" [message]="tr('pages.cash.error')"><button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button></gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [(open)]="showContribution" [title]="tr('pages.cash.addContribution')">
      <p class="hint mb-3">{{ tr('pages.cash.contributionHint') }}</p>
      <gg-money-field [label]="tr('pages.cash.contributed')" fieldId="contribution-amount" [(value)]="contributionAmount" />
      <gg-select-field class="mt-3" [label]="tr('pages.cash.member')" icon="users" fieldId="contribution-member" [placeholder]="tr('common.chooseMember')" [options]="memberOptions()" [(value)]="memberId" />
      @if (members.isError()) { <button type="button" class="btn btn-outline mt-2" (click)="members.refetch()">{{ tr('pages.cash.retryMembers') }}</button> }
      <gg-date-field class="mt-3" [label]="tr('pages.cash.contributedOn')" [(value)]="contributionDate" [max]="fmt.today()" />
      @if (q.data()?.opening; as opening) {
        @if (contributionDate() && contributionDate() < opening.date) { <p class="hint mt-1.5 px-1">{{ tr('pages.cash.beforeCount') }}</p> }
      }
      <gg-text-field class="mt-3" [label]="tr('pages.cash.note')" icon="edit" [(value)]="contributionNote" [maxlength]="1000" />
      <button type="button" class="btn btn-primary mt-5" [disabled]="!memberId() || !contributionDate() || !contributionMinor() || contribution.isPending()" (click)="saveContribution()">{{ tr('pages.cash.submitContribution', { amount: fmt.money(contributionMinor() ?? 0) }) }}</button>
    </gg-sheet>
  `,
})
export class CashPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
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
    success: () => tr('pages.cash.contributionDone'),
  });

  protected readonly opening = command((api, amountMinor: number) => api.post('/money/cash/opening', { amountMinor }), {
    success: () => tr('pages.cash.openingDone'),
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
