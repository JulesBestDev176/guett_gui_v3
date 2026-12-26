import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import type { AgeBracketDto, PriceItemDto } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, Icon, MoneyField, PageHeader, SelectField, Sheet, StateView, Stepper, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, productArt, type Article } from '../data-access/sales';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

type Unit = 'd' | 'w' | 'm';
type Product = Article['product'];

const DAYS: Record<Unit, number> = { d: 1, w: 7, m: 30 };

/** Libellé d'une tranche d'âge à partir du nombre et de l'unité choisis. */
function toLabel(count: number, unit: Unit): string {
  if (unit === 'd') return count === 1 ? '1 jour' : `${count} jours`;
  if (unit === 'w') return count === 1 ? '1 semaine' : `${count} semaines`;
  return `${count} mois`;
}

/** Prix par race : œufs, puis poussins et poulets par âge. Un article sans prix se touche pour le fixer. */
@Component({
  selector: 'gg-prices',
  imports: [Art, Chips, DateField, Icon, MoneyField, PageHeader, SelectField, Sheet, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.prices')" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      <gg-chips [options]="breedOptions()" [(value)]="breedId" [label]="tr('common.breed')" />
      @if (q.isPending() || brackets.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        @for (g of groups(); track g.title) {
          <h2 class="section-title">{{ g.title }}</h2>
          <div class="card-flush">
            @for (a of g.articles; track a.key) {
              <button type="button" class="row" [disabled]="!session.canWrite()" (click)="startEdit(a)">
                <span class="tile"><gg-art [name]="productArt(a.product)" [size]="30" /></span>
                <span class="row-main row-title">{{ a.product === 'HATCHING_EGG' ? tr('common.toHatch') : a.product === 'TABLE_EGG' ? tr('common.toEat') : a.label }}</span>
                @if (priceOf(a); as p) { <b class="tnum rounded-full bg-[#ddf3e5] px-4 py-2 text-brand-text">{{ fmt.money(p.unitPriceMinor) }}</b> }
                @else { <span class="text-[14px] text-text">{{ tr('common.priceToSet') }}</span> }
                @if (session.canWrite()) { <gg-icon name="chevron" [size]="18" color="var(--color-dash)" /> }
              </button>
            } @empty { <p class="p-4 text-detail">{{ tr('pages.prices.noneHint') }}</p> }
          </div>
        }
      }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="startAdd()">{{ tr('pages.prices.addPrice') }}</button></div> }

    <gg-sheet [open]="!!editing()" (openChange)="!$event && editing.set(null)" [title]="current() ? tr('pages.prices.changePrice') : tr('pages.prices.setPrice')">
      <p class="hint -mt-2 mb-3">{{ serverText(editing()?.label ?? '') }}, {{ breedName() }}{{ current() ? tr('pages.prices.currentPart', { amount: fmt.money(current()!.unitPriceMinor) }) : '' }}</p>
      <gg-money-field [label]="current() ? tr('pages.prices.newPrice') : tr('common.prices')" fieldId="p" [(value)]="value" [hint]="tr('pages.prices.keepHint')" />
      <gg-date-field class="mt-3" [label]="tr('pages.prices.from')" [(value)]="from" />
      <button class="btn btn-primary mt-4 w-full" [disabled]="!minor() || save.isPending()" (click)="saveEdit()">{{ save.isPending() ? tr('common.saving') : tr('common.saveAmount', { amount: fmt.money(minor() ?? 0) }) }}</button>
      @if (current(); as p) {
        @if (confirming()) {
          <p class="error-text mt-4 text-center">{{ tr('pages.prices.deleteConfirm') }}</p>
          <div class="mt-2 flex gap-2">
            <button class="btn btn-outline flex-1" (click)="confirming.set(false)">{{ tr('common.cancel') }}</button>
            <button class="btn btn-danger flex-1" [disabled]="removePrice.isPending()" (click)="deletePrice(p)">{{ tr('common.confirm') }}</button>
          </div>
        } @else { <button class="btn btn-danger mt-3 w-full" (click)="confirming.set(true)">{{ tr('pages.prices.deletePrice') }}</button> }
      }
    </gg-sheet>

    <gg-sheet [(open)]="adding" [title]="tr('pages.prices.addPrice')">
      <h3 class="label">{{ tr('common.product') }}</h3>
      <gg-chips [options]="products" [value]="product()" (valueChange)="setProduct($event ?? 'BIRD')" [label]="tr('common.product')" />
      <h3 class="label mt-4">{{ tr('common.breed') }}</h3>
      <gg-chips [options]="allBreedOptions()" [(value)]="addBreedId" [label]="tr('common.breed')" />
      @if (product() === 'BIRD') {
        <gg-select-field class="mt-4" [label]="tr('common.age')" icon="calendar" fieldId="add-bracket" [options]="bracketOptions()" [value]="bracketId()" (valueChange)="bracketId.set($event); confirming.set(false)" />
        @if (bracketId() === 'new') {
          <div class="card mt-3">
            <div class="flex items-center justify-between"><span class="font-semibold">{{ tr('pages.prices.fromAge', { newLabel: newLabel() }) }}</span><gg-stepper [(value)]="newCount" [min]="1" [max]="9999" [label]="tr('common.age')" /></div>
            <div class="mt-3"><gg-chips [options]="units" [value]="newUnit()" (valueChange)="newUnit.set($event ?? 'w')" [label]="tr('common.unit')" /></div>
            @if (conflicting(); as c) { <p class="error-text" role="alert">{{ tr('pages.prices.exists', { label: c.label }) }}</p> }
          </div>
        } @else if (bracketId()) {
          @if (confirming()) {
            <p class="error-text mt-3 text-center">{{ tr('pages.prices.deleteBracketConfirm') }}</p>
            <div class="mt-2 flex gap-2">
              <button class="btn btn-outline flex-1" (click)="confirming.set(false)">{{ tr('common.cancel') }}</button>
              <button class="btn btn-danger flex-1" [disabled]="removeBracket.isPending()" (click)="deleteBracket()">{{ tr('common.confirm') }}</button>
            </div>
          } @else { <button class="btn btn-ghost mt-1 !text-bad" (click)="confirming.set(true)">{{ tr('pages.prices.deleteBracket') }}</button> }
        }
      }
      <gg-money-field class="mt-4" [label]="tr('common.prices')" fieldId="add-price" [(value)]="value" />
      <gg-date-field class="mt-3" [label]="tr('pages.prices.from')" [(value)]="from" />
      @if (existing(); as p) { <div class="alert alert-bad mt-3" role="alert">{{ tr('pages.prices.aPriceOf') }} <b>{{ fmt.money(p.unitPriceMinor) }}</b> {{ tr('pages.prices.alreadyThere') }}</div> }
      <button class="btn btn-primary mt-4 w-full" [disabled]="!canAdd() || saveAdd.isPending()" (click)="add()">{{ saveAdd.isPending() ? tr('common.saving') : tr('common.saveAmount', { amount: fmt.money(minor() ?? 0) }) }}</button>
    </gg-sheet>
  `,
})
export class PricesPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly productArt = productArt;
  private readonly breeds = breedsQuery();
  protected readonly brackets = bracketsQuery();
  protected readonly q = query<PriceItemDto[]>(() => ['prices'], () => '/prices');
  protected readonly breedId = signal<string | null>(null);
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly allBreedOptions = computed<Option<string | null>[]>(() => [...this.breedOptions(), { value: null, label: tr('common.all') }]);
  protected readonly breedName = computed(() => this.breeds.data()?.find((b) => b.id === this.breedId())?.name ?? '');

  protected readonly groups = computed(() => {
    const all = articlesFrom(this.brackets.data() ?? []);
    return [
      { title: tr('common.eggs'), articles: all.filter((a) => a.product !== 'BIRD') },
      { title: tr('common.chicksAndChickens'), articles: all.filter((a) => a.product === 'BIRD') },
    ];
  });

  // Montant et date partagés par les deux saisies (une seule est ouverte à la fois).
  protected readonly value = signal('');
  protected readonly minor = computed(() => this.fmt.parseMoney(this.value()) || null);
  protected readonly from = signal<string>(this.fmt.today());
  protected readonly confirming = signal(false);

  protected readonly editing = signal<Article | null>(null);
  protected readonly current = computed(() => { const a = this.editing(); return a ? this.priceOf(a) : undefined; });
  protected readonly save = command((api, body: unknown) => api.post('/prices', body), { success: () => tr('pages.prices.saved') });
  protected readonly removePrice = command((api, id: string) => api.delete(`/prices/${id}`), { success: () => tr('pages.prices.deleted') });

  protected readonly adding = signal(false);
  protected readonly products: Option<Product>[] = [{ value: 'BIRD', label: tr('common.chicksAndChickens') }, { value: 'HATCHING_EGG', label: tr('common.hatchingEggs') }, { value: 'TABLE_EGG', label: tr('common.tableEggs') }];
  protected readonly units: Option<Unit>[] = [{ value: 'd', label: tr('common.days') }, { value: 'w', label: tr('pages.prices.weeks') }, { value: 'm', label: tr('common.months') }];
  protected readonly product = signal<Product>('BIRD');
  protected readonly addBreedId = signal<string | null>(null);
  protected readonly bracketId = signal('');
  protected readonly bracketOptions = computed(() => [...(this.brackets.data() ?? []).map((b) => ({ value: b.id, label: serverText(b.label) })), { value: 'new', label: tr('pages.prices.otherAge') }]);
  protected readonly newCount = signal(1);
  protected readonly newUnit = signal<Unit>('w');
  protected readonly newLabel = computed(() => toLabel(this.newCount(), this.newUnit()));
  private readonly newCode = computed(() => `${this.newCount()}${this.newUnit().toUpperCase()}`);
  protected readonly conflicting = computed(() => (this.brackets.data() ?? []).find((b) => b.code === this.newCode()));
  protected readonly removeBracket = command((api, id: string) => api.delete(`/age-brackets/${id}`), { success: () => tr('pages.prices.bracketDeleted') });
  protected readonly saveAdd = command(async (api, x: { bracket: object | null; price: object }) => {
    const created = x.bracket ? await api.post<AgeBracketDto>('/age-brackets', x.bracket) : null;
    return api.post('/prices', created ? { ...x.price, ageBracketId: created.id } : x.price);
  }, { success: () => tr('pages.prices.saved') });

  protected readonly existing = computed(() => {
    const ageBracketId = this.product() === 'BIRD' ? this.bracketId() : null;
    if (ageBracketId === '' || ageBracketId === 'new') return undefined;
    return this.active().find((p) => p.breedId === this.addBreedId() && p.product === this.product() && p.ageBracketId === ageBracketId);
  });
  protected readonly canAdd = computed(() => !!this.minor() && !this.existing() && (this.product() !== 'BIRD' || (this.bracketId() === 'new' ? !this.conflicting() : !!this.bracketId())));

  private readonly active = computed(() => {
    const t = this.fmt.today();
    return (this.q.data() ?? []).filter((p) => p.validFrom <= t && (!p.validTo || p.validTo >= t));
  });

  constructor() {
    effect(() => {
      const b = this.breeds.data();
      if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id);
    });
  }

  /** Prix actif : celui de la race passe avant celui de toutes les races. */
  priceOf(a: Article) {
    return this.active()
      .filter((p) => (p.breedId === this.breedId() || p.breedId === null) && p.product === a.product && p.ageBracketId === a.ageBracketId)
      .sort((x, y) => (x.breedId === null ? 1 : 0) - (y.breedId === null ? 1 : 0))[0];
  }

  private reset(value = '') {
    this.value.set(value);
    this.from.set(this.fmt.today());
    this.confirming.set(false);
  }

  startEdit(a: Article) {
    const p = this.priceOf(a);
    this.reset(p ? this.fmt.amount(p.unitPriceMinor) : '');
    this.editing.set(a);
  }

  saveEdit() {
    const a = this.editing()!;
    this.save.mutate({ breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', unitPriceMinor: this.minor(), validFrom: this.from() }, { onSuccess: () => this.editing.set(null) });
  }

  deletePrice(p: PriceItemDto) {
    this.removePrice.mutate(p.id, { onSuccess: () => this.editing.set(null) });
  }

  setProduct(product: Product) {
    this.product.set(product);
    this.confirming.set(false);
  }

  startAdd() {
    this.reset();
    this.product.set('BIRD');
    this.addBreedId.set(this.breedId());
    this.bracketId.set(this.brackets.data()?.[0]?.id ?? 'new');
    this.newCount.set(1);
    this.newUnit.set('w');
    this.adding.set(true);
  }

  deleteBracket() {
    const id = this.bracketId();
    this.removeBracket.mutate(id, {
      onSuccess: () => {
        this.bracketId.set(this.brackets.data()?.find((b) => b.id !== id)?.id ?? 'new');
        this.confirming.set(false);
      },
    });
  }

  add() {
    const bird = this.product() === 'BIRD';
    const isNew = bird && this.bracketId() === 'new';
    this.saveAdd.mutate({
      bracket: isNew ? { code: this.newCode(), minDays: this.newCount() * DAYS[this.newUnit()], maxDays: null, label: this.newLabel() } : null,
      price: { breedId: this.addBreedId(), product: this.product(), ageBracketId: bird && !isNew ? this.bracketId() : null, sex: 'MIXED', unitPriceMinor: this.minor(), validFrom: this.from() },
    }, { onSuccess: () => this.adding.set(false) });
  }
}
