import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Order } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, Icon, PageHeader, Segmented, Stepper, type Option } from '../../../shared/ui';
import { bracketsQuery, breedsQuery, methodsQuery } from '../data-access/sales';

/** Maquette « Vente rapide » : œufs ou sujets, race, quantité, moyen de paiement, encaisser. */
@Component({
  selector: 'gg-quick-sale',
  imports: [Chips, Icon, PageHeader, Segmented, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Vente rapide" />
    <div class="page !pb-40">
      <div class="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Produit">
        <button type="button" role="radio" class="choice !items-center !py-5 !text-center" [attr.aria-checked]="kind() === 'eggs'" (click)="kind.set('eggs'); sub.set('TABLE_EGG')"><gg-icon name="egg" [size]="30" /><b>Œufs</b></button>
        <button type="button" role="radio" class="choice !items-center !py-5 !text-center" [attr.aria-checked]="kind() === 'birds'" (click)="kind.set('birds'); sub.set(brackets.data()?.[0]?.id ?? null)"><gg-icon name="chick" [size]="30" /><b>Sujets</b></button>
      </div>
      <div class="-mx-4 mt-4 overflow-x-auto px-4 pb-1"><gg-chips [options]="subOptions()" [(value)]="sub" label="Type" /></div>
      <div class="mt-4"><gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" /></div>

      <div class="card mt-4 py-6">
        <gg-stepper size="lg" [(value)]="qty" [min]="1" label="Quantité" />
        <p class="mt-3 text-center text-text"><span class="tnum">{{ unit() !== null ? fmt.money(unit()) : 'Pas de prix' }}</span> pièce</p>
      </div>

      <h2 class="section-title">Paiement</h2>
      <gg-segmented [options]="methodOptions()" [(value)]="methodId" label="Moyen de paiement" />
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="unit() === null || !breedId() || !methodId() || save.isPending()" (click)="submit()">Encaisser {{ fmt.money(total()) }}</button></div>
  `,
})
export class QuickSalePage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  protected readonly kind = signal<'eggs' | 'birds'>('eggs');
  protected readonly sub = signal<string | null>('TABLE_EGG');
  protected readonly breedId = signal<string | null>(null);
  protected readonly qty = signal(10);
  protected readonly methodId = signal<string | null>(null);
  protected readonly brackets = bracketsQuery();
  private readonly breeds = breedsQuery();
  private readonly methods = methodsQuery();
  protected readonly product = computed(() => (this.kind() === 'birds' ? 'BIRD' : (this.sub() as 'TABLE_EGG' | 'HATCHING_EGG')));
  protected readonly bracketId = computed(() => (this.kind() === 'birds' ? this.sub() : null));
  private readonly price = query<{ unitPriceMinor: number | null }>(() => ['price', this.breedId(), this.product(), this.bracketId()], () => (this.breedId() ? '/price' : null), () => ({ breedId: this.breedId(), product: this.product(), ageBracketId: this.bracketId() }));
  protected readonly unit = computed(() => this.price.data()?.unitPriceMinor ?? null);
  protected readonly total = computed(() => (this.unit() ?? 0) * this.qty());
  protected readonly subOptions = computed<Option<string | null>[]>(() =>
    this.kind() === 'eggs' ? [{ value: 'TABLE_EGG', label: 'À manger' }, { value: 'HATCHING_EGG', label: 'À couver' }] : (this.brackets.data() ?? []).map((b) => ({ value: b.id, label: b.label.replace('semaine', 'sem.') })),
  );
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).slice(0, 3).map((m) => ({ value: m.id, label: m.label.replace('Orange Money', 'Orange M.') })));
  protected readonly save = command((api, body: unknown) => api.post<Order>('/quick-sales', body), { success: () => `${this.fmt.money(this.total())} encaissés` });

  constructor() {
    effect(() => { const b = this.breeds.data(); if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id); });
    effect(() => { const m = this.methods.data(); if (m?.length && !this.methodId()) this.methodId.set(m.find((x) => x.code === 'CASH')?.id ?? m[0]!.id); });
  }

  submit() {
    this.save.mutate(
      { date: this.fmt.today(), breedId: this.breedId(), product: this.product(), ageBracketId: this.bracketId(), quantity: this.qty(), unitPriceMinor: this.unit(), methodId: this.methodId() },
      { onSuccess: () => void this.router.navigateByUrl('/') },
    );
  }
}
