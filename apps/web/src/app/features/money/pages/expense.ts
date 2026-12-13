import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EXPENSE_CATEGORIES, type Member, type StockItem } from '@guettgui/contracts';
import { TranslocoService } from '@jsverse/transloco';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Chips, PageHeader, Stepper, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-expense',
  imports: [FormsModule, Chips, PageHeader, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Dépense" />
    <div class="page !pb-40">
      <label class="label" for="amt">Montant ({{ fmt.currency().displaySymbol }})</label>
      <input id="amt" class="field tnum !min-h-16 text-[28px] font-semibold" inputmode="numeric" [ngModel]="amount()" (ngModelChange)="amount.set($event)" autofocus />
      <span class="label mt-4">Pour quoi ?</span>
      <gg-chips [options]="categories" [(value)]="category" label="Catégorie" />
      <label class="label mt-4" for="desc">Détail (facultatif)</label>
      <input id="desc" class="field" [(ngModel)]="description" placeholder="Ex. : 2 sacs d’aliment démarrage" />
      <span class="label mt-4">Payé par</span>
      <gg-chips [options]="memberOptions()" [(value)]="paidBy" label="Payé par" />
      @if (stockable()) {
        <label class="card mt-4 flex min-h-14 items-center gap-3"><input type="checkbox" class="size-6 accent-[#c2410c]" [(ngModel)]="addToStock" /><span class="flex-1 font-medium">Ajouter au stock</span></label>
        @if (addToStock) {
          <select class="field mt-3" [(ngModel)]="stockItemId" aria-label="Article"><option [ngValue]="null">Choisir l’article…</option>@for (s of stock.data(); track s.id) { <option [ngValue]="s.id">{{ s.name }}</option> }</select>
          <div class="card mt-3 flex items-center justify-between"><span>Quantité</span><gg-stepper [(value)]="stockQty" [min]="1" label="Quantité" /></div>
        }
      }
      <label class="label mt-4" for="date">Date</label>
      <input id="date" type="date" class="field" [max]="fmt.today()" [(ngModel)]="date" />
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!(+amount() > 0) || !category() || save.isPending()" (click)="submit()">Enregistrer {{ fmt.money(+amount() || 0) }}</button></div>
  `,
})
export class ExpensePage {
  protected readonly fmt = inject(Format);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly t = inject(TranslocoService);
  protected readonly amount = signal('');
  protected readonly category = signal<string | null>('FEED');
  protected readonly paidBy = signal<string | null>(this.session.me()?.user.id ?? null);
  protected description = '';
  protected date = this.fmt.today();
  protected addToStock = false;
  protected stockItemId: string | null = null;
  protected readonly stockQty = signal(1);
  protected readonly categories: Option<string>[] = EXPENSE_CATEGORIES.map((c) => ({ value: c, label: this.t.translate(`expense.${c}`) }));
  private readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly stock = query<StockItem[]>(() => ['stock-items'], () => '/stock-items');
  protected readonly memberOptions = computed<Option<string | null>[]>(() => (this.members.data() ?? []).filter((m) => m.status === 'ACTIVE').map((m) => ({ value: m.userId, label: m.fullName.split(' ')[0] ?? m.fullName })));
  protected readonly stockable = computed(() => ['FEED', 'VITAMINS', 'MEDICINE', 'VACCINES'].includes(this.category() ?? ''));
  protected readonly save = command((api, body: unknown) => api.post('/expenses', body), { success: () => 'Dépense enregistrée' });

  submit() {
    this.save.mutate(
      {
        date: this.date, category: this.category(), amountMinor: Math.round(+this.amount()), description: this.description.trim() || undefined, paidById: this.paidBy() ?? undefined,
        stock: this.stockable() && this.addToStock && this.stockItemId ? { stockItemId: this.stockItemId, quantity: this.stockQty() } : undefined,
      },
      { onSuccess: () => void this.router.navigateByUrl('/argent') },
    );
  }
}
