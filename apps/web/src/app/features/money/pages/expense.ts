import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CONTINUOUS_UNITS, EXPENSE_CATEGORIES, EXPENSE_STOCK_KINDS, expenseInput, stockQuantity, type ContinuousUnit, type ExpenseCategory, type ExpenseFunding, type Member, type StockItem } from '@guettgui/contracts';
import { Outbox } from '../../../core/offline/outbox';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, injectOptions, tr } from '../../../core/i18n/i18n';
import { Chips, DateField, MoneyField, PageHeader, SelectField, TextField, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-expense',
  imports: [Chips, DateField, LabelPipe, MoneyField, PageHeader, SelectField, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.expense.recordExpense')" />
    <form class="page !pb-40" (submit)="$event.preventDefault(); submit()">
      <gg-money-field [label]="tr('common.amount')" fieldId="amt" [(value)]="amount" />

      <h2 class="label mt-5">{{ tr('common.whatFor') }}</h2>
      <gg-chips [options]="categoryOptions" [value]="category()" (valueChange)="changeCategory($event ?? '')" [label]="tr('common.whatFor')" />

      @if (category() && !requiredKind()) {
        <label class="card mt-4 flex min-h-14 items-center gap-3 !py-3">
          <input type="checkbox" class="size-5 accent-action" [checked]="trackStock()" (change)="trackStock.set(!trackStock())" />
          {{ tr('pages.expense.addToStock') }}
        </label>
      }
      @if (usesStock()) {
        <section class="mt-5" aria-labelledby="stock-heading">
          <h2 id="stock-heading" class="label">{{ tr('pages.expense.stockIn') }}</h2>
          <gg-select-field [label]="tr('common.item')" icon="box" fieldId="item" [placeholder]="tr('pages.expense.chooseItem')" [options]="articleOptions()" [(value)]="itemId" />
          @if (stock.isError()) {
            <p class="hint mt-2" role="alert">{{ tr('pages.expense.itemsError') }}</p>
            <button type="button" class="btn btn-outline mt-2" (click)="stock.refetch()">{{ tr('common.retry') }}</button>
          }
          @if (itemId() === 'new') {
            <gg-text-field class="mt-3" [label]="tr('pages.expense.itemName')" icon="edit" fieldId="item-name" [(value)]="itemName" [maxlength]="120" />
            @if (!requiredKind()) { <gg-select-field class="mt-3" [label]="tr('pages.expense.itemKind')" icon="tag" fieldId="kind" [options]="kindOptions" [(value)]="kind" /> }
            <gg-select-field class="mt-3" [label]="tr('common.countedIn')" icon="scale" fieldId="unit" [options]="unitOptions" [(value)]="unit" />
          }
          @if (stockUnit(); as selectedUnit) {
            <gg-text-field class="mt-3" [label]="tr('common.quantity')" icon="plus" fieldId="quantity" [unit]="'unit' | label: selectedUnit" [inputmode]="continuous() ? 'decimal' : 'numeric'" [(value)]="quantity"
              [error]="quantity() && quantityValue() === null ? (continuous() ? tr('pages.expense.badDecimal') : tr('pages.expense.badWhole')) : null" />
          }
        </section>
      }

      <h2 class="label mt-5">{{ tr('pages.expense.funding') }}</h2>
      <gg-chips [options]="fundingOptions" [(value)]="funding" [label]="tr('pages.expense.funding')" />
      <gg-select-field class="mt-3" [label]="funding() === 'PERSONAL' ? tr('pages.expense.memberWhoPaid') : tr('pages.expense.paidBy')" icon="users" fieldId="payer" [placeholder]="funding() === 'PERSONAL' ? tr('common.chooseMember') : tr('pages.expense.choosePayer')" [options]="payerOptions()" [value]="selectedPayer()" (valueChange)="selectPayer($event)" />
      @if (members.isError()) {
        <p class="hint mt-2" role="alert">{{ tr('pages.expense.membersError') }}</p>
        <button type="button" class="btn btn-outline mt-2" (click)="members.refetch()">{{ tr('common.retry') }}</button>
      }
      <gg-date-field class="mt-3" [label]="tr('pages.expense.paidOn')" [(value)]="date" [max]="fmt.today()" />
      <gg-text-field class="mt-3" [label]="tr('pages.expense.detail')" icon="edit" fieldId="desc" [(value)]="description" [maxlength]="1000" />

      <div class="bottom-bar">
        <button type="submit" class="btn btn-primary" [disabled]="!draft() || save.isPending() || save.isSuccess()">
          {{ save.isPending() ? tr('common.saving') : amountMinor() ? tr('common.saveAmount', { amount: fmt.money(amountMinor()!) }) : tr('pages.expense.submit') }}
        </button>
      </div>
    </form>
  `,
})
export class ExpensePage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  private readonly session = inject(Session);
  private readonly options = injectOptions();
  protected readonly categoryOptions = this.options('expense', EXPENSE_CATEGORIES);
  protected readonly kindOptions = this.options('stockKind', ['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER']);
  protected readonly unitOptions = this.options('unit', ['BAG', 'KG', 'G', 'L', 'ML', 'UNIT', 'DOSE']);
  protected readonly fundingOptions: Option<ExpenseFunding>[] = [{ value: 'CASH', label: tr('pages.expense.fromCash') }, { value: 'PERSONAL', label: tr('pages.expense.fromMember') }];
  protected readonly category = signal<ExpenseCategory | ''>('');
  protected readonly amount = signal('');
  protected readonly funding = signal<ExpenseFunding | null>('CASH');
  private readonly paidBy = signal(this.session.me()?.user.id ?? '');
  private readonly personalPayer = signal('');
  protected readonly selectedPayer = computed(() => this.funding() === 'PERSONAL' ? this.personalPayer() : this.paidBy());
  protected readonly date = signal<string>(this.fmt.today());
  protected readonly trackStock = signal(false);
  protected readonly itemId = signal('');
  protected readonly itemName = signal('');
  protected readonly kind = signal<string>('OTHER');
  protected readonly unit = signal<string>('BAG');
  protected readonly quantity = signal('');
  protected readonly description = signal('');
  protected readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly stock = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  protected readonly payers = computed(() => {
    const active = (this.members.data() ?? []).filter((member) => member.status === 'ACTIVE')
      .map((member) => ({ id: member.userId, name: member.fullName }));
    const user = this.session.me()?.user;
    if (this.funding() !== 'PERSONAL' && user && !active.some((member) => member.id === user.id)) active.unshift({ id: user.id, name: user.fullName });
    return active;
  });
  protected readonly payerOptions = computed(() => this.payers().map((p) => ({ value: p.id, label: p.name })));
  protected readonly requiredKind = computed(() => EXPENSE_STOCK_KINDS[this.category() as keyof typeof EXPENSE_STOCK_KINDS]);
  protected readonly usesStock = computed(() => !!this.category() && (!!this.requiredKind() || this.trackStock()));
  protected readonly articles = computed(() => (this.stock.data() ?? []).filter((item) => !this.requiredKind() || item.kind === this.requiredKind()));
  protected readonly articleOptions = computed(() => [...this.articles().map((item) => ({ value: item.id, label: item.name })), { value: 'new', label: tr('pages.expense.createItem') }]);
  private readonly item = computed(() => this.articles().find((item) => item.id === this.itemId()));
  protected readonly stockUnit = computed(() => this.itemId() === 'new' ? this.unit() : this.item()?.unit);
  protected readonly continuous = computed(() => CONTINUOUS_UNITS.includes(this.stockUnit() as ContinuousUnit));

  protected readonly amountMinor = computed(() => this.fmt.parseMoney(this.amount()) || null);

  protected readonly quantityValue = computed(() => {
    const text = this.quantity().trim();
    if (!/^\d+(?:[,.]\d{1,3})?$/.test(text)) return null;
    const quantity = Number(text.replace(',', '.'));
    if (!stockQuantity.safeParse(quantity).success) return null;
    if (!this.continuous() && (!Number.isInteger(quantity) || quantity > 10000)) return null;
    return quantity;
  });

  protected readonly draft = computed(() => {
    if (!this.funding() || !this.amountMinor() || this.date() > this.fmt.today() || !this.payers().some((payer) => payer.id === this.selectedPayer())) return null;
    let stock;
    if (this.usesStock()) {
      const quantity = this.quantityValue();
      if (!quantity) return null;
      const item = this.item();
      if (item) stock = { stockItemId: item.id, quantity };
      else if (this.itemId() === 'new') stock = { newItem: { name: this.itemName().trim(), kind: this.requiredKind() ?? this.kind(), unit: this.unit() }, quantity };
      else return null;
    }
    const result = expenseInput.safeParse({ date: this.date(), category: this.category(), amountMinor: this.amountMinor(), paidById: this.selectedPayer(), funding: this.funding(), stock });
    return result.success ? result.data : null;
  });

  protected readonly save = command((_api, body: unknown) => this.outbox.send('/expenses', body, tr('common.expense')), { success: (result) => result.queued ? tr('common.queuedWrite') : tr('pages.expense.done') });

  protected selectPayer(id: string) {
    if (this.funding() === 'PERSONAL') this.personalPayer.set(id);
    else this.paidBy.set(id);
  }

  changeCategory(category: ExpenseCategory | '') {
    this.category.set(category);
    this.itemId.set('');
    this.quantity.set('');
    this.trackStock.set(false);
  }

  submit() {
    const draft = this.draft();
    if (!draft || this.save.isPending() || this.save.isSuccess()) return;
    this.save.mutate({ ...draft, description: this.description().trim() || undefined }, { onSuccess: () => void this.router.navigateByUrl('/argent') });
  }
}
