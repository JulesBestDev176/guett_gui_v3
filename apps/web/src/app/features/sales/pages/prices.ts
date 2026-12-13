import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { PriceItemDto } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { PageHeader, Segmented, Sheet, StateView, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, type Article } from '../data-access/sales';

@Component({
  selector: 'gg-prices',
  imports: [FormsModule, PageHeader, Segmented, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Prix" />
    <div class="page">
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (a of articles(); track a.key) {
            <button type="button" class="row" [disabled]="!session.canWrite()" (click)="edit(a)">
              <span class="row-main row-title">{{ a.label }}</span>
              <b class="tnum">{{ priceOf(a)?.unitPriceMinor !== undefined ? fmt.money(priceOf(a)!.unitPriceMinor) : '—' }}</b>
            </button>
          }
        </div>
        <p class="hint mt-3 px-1">Un nouveau prix vaut pour les nouvelles commandes ; les commandes déjà prises gardent leur prix.</p>
      }
    </div>
    <gg-sheet [open]="!!editing()" (openChange)="!$event && editing.set(null)" [title]="'Prix · ' + (editing()?.label ?? '')">
      <label class="label" for="p">Nouveau prix ({{ fmt.currency().displaySymbol }})</label>
      <input id="p" class="field tnum text-[22px]" inputmode="numeric" [(ngModel)]="value" />
      <label class="label mt-3" for="from">À partir du</label>
      <input id="from" class="field" type="date" [(ngModel)]="from" />
      <button class="btn btn-primary mt-4" [disabled]="!(+value > 0)" (click)="save()">Enregistrer</button>
    </gg-sheet>
  `,
})
export class PricesPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly breeds = breedsQuery();
  private readonly brackets = bracketsQuery();
  protected readonly q = query<PriceItemDto[]>(() => ['prices'], () => '/prices');
  protected readonly breedId = signal<string | null>(null);
  protected readonly editing = signal<Article | null>(null);
  protected value = '';
  protected from = this.fmt.today();
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly articles = computed(() => articlesFrom(this.brackets.data() ?? []));
  private readonly mutate = command((api, body: unknown) => api.post('/prices', body), { success: () => 'Prix enregistré' });

  constructor() {
    effect(() => { const b = this.breeds.data(); if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id); });
  }

  priceOf(a: Article) {
    const t = this.fmt.today();
    return (this.q.data() ?? []).filter((p) => (p.breedId === this.breedId() || p.breedId === null) && p.product === a.product && p.ageBracketId === a.ageBracketId && p.validFrom <= t && (!p.validTo || p.validTo >= t))
      .sort((x, y) => (x.breedId === null ? 1 : 0) - (y.breedId === null ? 1 : 0))[0];
  }
  edit(a: Article) {
    this.value = String(this.priceOf(a)?.unitPriceMinor ?? '');
    this.editing.set(a);
  }
  save() {
    const a = this.editing()!;
    this.mutate.mutate({ breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', unitPriceMinor: Math.round(+this.value), validFrom: this.from }, { onSuccess: () => this.editing.set(null) });
  }
}
