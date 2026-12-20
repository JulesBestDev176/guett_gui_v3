import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CONTINUOUS_UNITS, EXPENSE_CATEGORIES, EXPENSE_STOCK_KINDS, expenseInput, stockQuantity, type ContinuousUnit, type ExpenseCategory, type ExpenseFunding, type Member, type StockItem } from '@guettgui/contracts';
import { Outbox } from '../../../core/offline/outbox';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { PageHeader } from '../../../shared/ui';

@Component({
  selector: 'gg-expense',
  imports: [FormsModule, PageHeader, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Noter une dépense" />
    <form class="page !pb-40" (ngSubmit)="submit()">
      <label class="label" for="category">Pour quoi ?</label>
      <select id="category" class="field" [ngModel]="category()" (ngModelChange)="changeCategory($event)" name="category" required>
        <option value="" disabled>Choisir un motif</option>
        @for (c of categories; track c) { <option [value]="c">{{ 'expense' | label: c }}</option> }
      </select>

      @if (category() && !requiredKind()) {
        <label class="card mt-3 flex min-h-14 items-center gap-3">
          <input type="checkbox" [ngModel]="trackStock()" (ngModelChange)="trackStock.set($event)" name="trackStock" />
          Ajouter cet achat au stock
        </label>
      }
      @if (usesStock()) {
        <section class="card mt-3" aria-labelledby="stock-heading">
          <h2 id="stock-heading" class="font-semibold">Entrée en stock</h2>
          <label class="label mt-3" for="item">Article</label>
          <select id="item" class="field" [ngModel]="itemId()" (ngModelChange)="itemId.set($event)" name="item" required>
            <option value="" disabled>Choisir un article</option>
            @for (item of articles(); track item.id) {
              <option [value]="item.id">{{ item.name }} · {{ 'unit' | label: item.unit }}</option>
            }
            <option value="new">Créer un article</option>
          </select>
          @if (stock.isError()) {
            <p class="hint mt-2" role="alert">Impossible de charger les articles.</p>
            <button type="button" class="btn btn-outline mt-2" (click)="stock.refetch()">Réessayer</button>
          }
          @if (itemId() === 'new') {
            <label class="label mt-3" for="item-name">Nom de l’article</label>
            <input id="item-name" class="field" [ngModel]="itemName()" (ngModelChange)="itemName.set($event)" name="itemName" maxlength="120" required />
            @if (!requiredKind()) {
              <label class="label mt-3" for="kind">Catégorie de stock</label>
              <select id="kind" class="field" [ngModel]="kind()" (ngModelChange)="kind.set($event)" name="kind">
                @for (k of kinds; track k) { <option [value]="k">{{ 'stockKind' | label: k }}</option> }
              </select>
            }
            <label class="label mt-3" for="unit">Unité</label>
            <select id="unit" class="field" [ngModel]="unit()" (ngModelChange)="unit.set($event)" name="unit">
              @for (u of units; track u) { <option [value]="u">{{ 'unit' | label: u }}</option> }
            </select>
          }
          @if (stockUnit(); as selectedUnit) {
            <label class="label mt-3" for="quantity">Quantité · {{ 'unit' | label: selectedUnit }}</label>
            <input id="quantity" class="field tnum" [attr.inputmode]="continuous() ? 'decimal' : 'numeric'" [ngModel]="quantity()" (ngModelChange)="quantity.set($event)" name="quantity" required />
            @if (quantity() && quantityValue() === null) {
              <p class="hint mt-1" role="alert">{{ continuous() ? 'Saisissez une quantité positive avec trois décimales au maximum.' : 'Saisissez un nombre entier de 1 à 10 000.' }}</p>
            }
          }
        </section>
      }

      <label class="label mt-4" for="amt">Montant total ({{ fmt.currency().displaySymbol }})</label>
      <input id="amt" class="field tnum" [attr.inputmode]="fmt.currency().minorUnits > 0 ? 'decimal' : 'numeric'" [ngModel]="amount()" (ngModelChange)="amount.set($event)" name="amount" required />
      @if (amount() && amountMinor() === null) {
        <p class="hint mt-1" role="alert">Saisissez un montant positif au format de la devise de l’élevage.</p>
      }

      <label class="label mt-4" for="expense-funding">Origine des fonds</label>
      <select id="expense-funding" class="field" [ngModel]="funding()" (ngModelChange)="funding.set($event)" name="funding" required>
        <option value="" disabled>Choisir l’origine des fonds</option>
        <option value="CASH">Caisse de l’élevage</option>
        <option value="PERSONAL">Fonds personnels d’un associé</option>
      </select>
      <label class="label mt-4" for="payer">{{ funding() === 'PERSONAL' ? 'Associé qui a payé' : 'Payé par' }}</label>
      <select id="payer" class="field" [ngModel]="selectedPayer()" (ngModelChange)="selectPayer($event)" name="paidBy" required>
        <option value="" disabled>{{ funding() === 'PERSONAL' ? 'Choisir un associé' : 'Choisir le payeur' }}</option>
        @for (member of payers(); track member.id) { <option [value]="member.id">{{ member.name }}</option> }
      </select>
      @if (members.isError()) {
        <p class="hint mt-2" role="alert">Impossible de charger la liste des membres.</p>
        <button type="button" class="btn btn-outline mt-2" (click)="members.refetch()">Réessayer</button>
      }
      <label class="label mt-4" for="date">Date</label>
      <input id="date" type="date" class="field" [max]="fmt.today()" [ngModel]="date()" (ngModelChange)="date.set($event)" name="date" required />
      <label class="label mt-4" for="desc">Détail (facultatif)</label>
      <input id="desc" class="field" [(ngModel)]="description" name="description" />

      <div class="bottom-bar">
        <button type="submit" class="btn btn-primary" [disabled]="!draft() || save.isPending() || save.isSuccess()">
          {{ save.isPending() ? 'Enregistrement…' : amountMinor() ? 'Enregistrer ' + fmt.money(amountMinor()!) : 'Enregistrer la dépense' }}
        </button>
      </div>
    </form>
  `,
})
export class ExpensePage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  private readonly session = inject(Session);
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly kinds = ['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER'] as const;
  protected readonly units = ['BAG', 'KG', 'G', 'L', 'ML', 'UNIT', 'DOSE'] as const;
  protected readonly category = signal<ExpenseCategory | ''>('');
  protected readonly amount = signal('');
  protected readonly funding = signal<ExpenseFunding | ''>('');
  private readonly paidBy = signal(this.session.me()?.user.id ?? '');
  private readonly personalPayer = signal('');
  protected readonly selectedPayer = computed(() => this.funding() === 'PERSONAL' ? this.personalPayer() : this.paidBy());
  protected readonly date = signal(this.fmt.today());
  protected readonly trackStock = signal(false);
  protected readonly itemId = signal('');
  protected readonly itemName = signal('');
  protected readonly kind = signal<StockItem['kind']>('OTHER');
  protected readonly unit = signal<StockItem['unit']>('BAG');
  protected readonly quantity = signal('');
  protected description = '';
  protected readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly stock = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  protected readonly payers = computed(() => {
    const active = (this.members.data() ?? []).filter((member) => member.status === 'ACTIVE')
      .map((member) => ({ id: member.userId, name: member.fullName }));
    const user = this.session.me()?.user;
    if (this.funding() !== 'PERSONAL' && user && !active.some((member) => member.id === user.id)) active.unshift({ id: user.id, name: user.fullName });
    return active;
  });
  protected readonly requiredKind = computed(() => EXPENSE_STOCK_KINDS[this.category() as keyof typeof EXPENSE_STOCK_KINDS]);
  protected readonly usesStock = computed(() => !!this.category() && (!!this.requiredKind() || this.trackStock()));
  protected readonly articles = computed(() => (this.stock.data() ?? []).filter((item) => !this.requiredKind() || item.kind === this.requiredKind()));
  private readonly item = computed(() => this.articles().find((item) => item.id === this.itemId()));
  protected readonly stockUnit = computed(() => this.itemId() === 'new' ? this.unit() : this.item()?.unit);
  protected readonly continuous = computed(() => CONTINUOUS_UNITS.includes(this.stockUnit() as ContinuousUnit));

  protected readonly amountMinor = computed(() => {
    const digits = this.fmt.currency().minorUnits;
    const match = /^(\d+)(?:[,.](\d+))?$/.exec(this.amount().trim());
    if (!match || (match[2]?.length ?? 0) > digits) return null;
    const minor = Number(match[1] + (match[2] ?? '').padEnd(digits, '0'));
    return Number.isSafeInteger(minor) && minor > 0 && minor <= 2147483647 ? minor : null;
  });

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

  protected readonly save = command((_api, body: unknown) => this.outbox.send('/expenses', body, 'Dépense'), { success: (result) => result.queued ? 'Saisie gardée en attente d’envoi' : 'Dépense enregistrée' });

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
    this.save.mutate({ ...draft, description: this.description.trim() || undefined }, { onSuccess: () => void this.router.navigateByUrl('/argent') });
  }
}
