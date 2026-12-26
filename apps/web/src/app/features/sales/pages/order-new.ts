import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Customer, IncubationBatch, Order, PriceItemDto, RearingLot } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, ForecastChip, MoneyField, PageHeader, Stepper, TextField, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, channelsQuery, customersQuery, methodsQuery } from '../data-access/sales';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-order-new',
  imports: [RouterLink, Art, Chips, DateField, ForecastChip, MoneyField, PageHeader, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.newOrder')" />
    <div class="page !pb-40">
      <div class="grid grid-cols-2 gap-2.5" role="radiogroup" [attr.aria-label]="tr('common.product')">
        <button type="button" role="radio" class="choice !items-center !py-3 !text-center" [attr.aria-checked]="kind() === 'eggs'" (click)="setKind('eggs')"><gg-art name="eggs" [size]="58" /><b>{{ tr('common.eggs') }}</b></button>
        <button type="button" role="radio" class="choice !items-center !py-3 !text-center" [attr.aria-checked]="kind() === 'birds'" (click)="setKind('birds')"><gg-art name="chicks" [size]="58" /><b>{{ tr('common.chicksAndChickens') }}</b></button>
      </div>

      <h2 class="label mt-5">{{ tr('common.breed') }}</h2>
      <gg-chips [options]="breedOptions()" [(value)]="breedId" [label]="tr('common.breed')" />

      <h2 class="label mt-5">{{ tr('pages.orderNew.which') }}</h2>
      @if (enrichedArticles().length) {
        <div class="grid grid-cols-2 gap-2.5" role="radiogroup" [attr.aria-label]="tr('common.item')">
          @for (a of enrichedArticles(); track a.key) {
            <button type="button" role="radio" class="choice" [attr.aria-checked]="articleKey() === a.key" (click)="articleKey.set(a.key)"><b>{{ a.product === 'HATCHING_EGG' ? tr('common.toHatch') : a.product === 'TABLE_EGG' ? tr('common.toEat') : a.label }}</b><span class="hint tnum">{{ fmt.money(a.unitPriceMinor) }}</span></button>
          }
        </div>
      } @else { <p class="hint">{{ tr('pages.orderNew.noPrice') }} <a routerLink="/ventes/prix" class="font-semibold text-brand-text underline">{{ tr('pages.orderNew.setPrice') }}</a></p> }

      @if (kind() === 'birds') {
        @if (lotSources().length) {
          <h2 class="label mt-5">{{ tr('pages.orderNew.inLots') }}</h2>
          <div class="card-flush">
            @for (s of lotSources(); track s.id) {
              <div class="row">
                <span class="tile"><gg-art name="chick" [size]="30" /></span>
                <span class="row-main"><span class="row-title block">{{ s.label }}</span><span class="row-sub block tnum">{{ tr('pages.orderNew.available', { available: s.available }) }}</span></span>
                <gg-stepper [value]="sel(s.id)" (valueChange)="setSel(s.id, $event)" [min]="0" [max]="s.available" [label]="s.label" />
              </div>
            }
          </div>
        }
        @if (batchSources().length) {
          <h2 class="label mt-5">{{ tr('pages.orderNew.comingHatches') }}</h2>
          <div class="card-flush !border-dashed !border-dash">
            @for (s of batchSources(); track s.id) {
              <div class="row" [class.opacity-50]="s.locked">
                <span class="row-main">
                  <span class="row-title block">{{ s.label }}</span>
                  <span class="row-sub block">{{ s.locked ? tr('pages.orderNew.takePrevious') : tr('pages.orderNew.around', { available: s.available, date: fmt.day(s.date, { relative: false }) }) }}</span>
                  @if (!s.locked) { <gg-forecast /> }
                </span>
                <gg-stepper [value]="sel(s.id)" (valueChange)="setSel(s.id, $event)" [min]="0" [max]="s.locked ? 0 : s.available" [label]="s.label" />
              </div>
            }
          </div>
        }
        @if (!lotSources().length && !batchSources().length && article()) { <p class="hint mt-4">{{ tr('pages.orderNew.nothing') }}</p> }
        @if (showSex() && totalQty() > 0) {
          <h2 class="label mt-5">{{ tr('common.sex') }}</h2>
          <gg-chips [options]="sexes" [value]="sex()" (valueChange)="sex.set($event ?? 'MIXED')" [label]="tr('common.sex')" />
        }
      } @else {
        <div class="mt-5"><gg-stepper size="lg" [(value)]="qty" [min]="1" [label]="tr('common.quantity')" /></div>
      }

      @if (hasBatchSelection()) {
        <div class="card mt-4 flex items-center justify-between gap-3 !border-dashed !border-dash"><span class="font-semibold">{{ tr('pages.orderNew.deliveryOn', { date: fmt.day(derivedDate(), { relative: false }) }) }}</span><gg-forecast /></div>
      } @else {
        <gg-date-field class="mt-4" [label]="tr('common.wantedFor')" [value]="wantedOn()" (valueChange)="wantedOn.set($any($event))" [min]="fmt.today()" />
      }

      <h2 class="section-title">{{ tr('common.customer') }}</h2>
      <gg-chips [options]="whoOptions" [value]="who()" (valueChange)="who.set($event ?? 'known')" [label]="tr('common.customer')" />
      @if (who() === 'known') {
        <gg-text-field class="mt-3" [label]="tr('common.nameOrPhone')" icon="search" [(value)]="search" />
        <div class="mt-2.5 flex flex-col gap-2.5" role="radiogroup" [attr.aria-label]="tr('common.customers')">
          @for (c of shownCustomers(); track c.id) {
            <button type="button" role="radio" class="choice !flex-row !items-center gap-3" [attr.aria-checked]="customerId() === c.id" (click)="customerId.set(c.id)">
              <span class="min-w-0 flex-1"><b class="block truncate">{{ serverText(c.name) }}</b><span class="hint block">{{ c.phone ? fmt.ltr(c.phone) : tr('common.noPhone') }}</span></span>
              @if (c.balanceMinor > 0) { <span class="hint tnum shrink-0">{{ tr('pages.orderNew.owes', { amount: fmt.amount(c.balanceMinor) }) }}</span> }
            </button>
          } @empty { <p class="hint">{{ tr('pages.orderNew.notFound') }}</p> }
        </div>
      } @else {
        <gg-text-field class="mt-3" [label]="tr('common.name')" icon="user" [(value)]="newName" />
        <gg-text-field class="mt-3" [label]="tr('common.phoneOptional')" icon="phone" type="tel" inputmode="tel" [(value)]="newPhone" />
        <h3 class="label mt-4">{{ tr('common.howKnown') }}</h3>
        <gg-chips [options]="channelOptions()" [(value)]="channelId" [label]="tr('common.howKnown')" />
      }

      <h2 class="section-title">{{ tr('pages.orderNew.advance') }}</h2>
      <gg-chips [options]="depositOptions" [(value)]="deposit" [label]="tr('pages.orderNew.advance')" />
      @if (deposit() === -1) { <gg-money-field class="mt-3" [label]="tr('pages.orderNew.advanceReceived')" [(value)]="otherDeposit" /> }
      @if (depositMinor()) {
        <h3 class="label mt-4">{{ tr('pages.orderNew.paidWith') }}</h3>
        <gg-chips [options]="methodOptions()" [(value)]="methodId" [label]="tr('pages.orderNew.paidWith')" />
      }
      <div class="card mt-4">
        <div class="flex items-baseline justify-between"><span>{{ effectiveQty() }} × {{ unit() !== null ? fmt.money(unit()) : '—' }}</span><b class="tnum text-[17px]">{{ fmt.money(total()) }}</b></div>
        <div class="mt-2.5 flex items-baseline justify-between border-t border-line pt-2.5"><span>{{ tr('common.leftToPay') }}</span><b class="tnum text-[20px] text-brand-text">{{ depositMinor() && total() === depositMinor() ? tr('common.nothingWord') : fmt.money(total() - depositMinor()) }}</b></div>
      </div>
      @if (depositMinor() > total()) { <p class="error-text" role="alert">{{ tr('pages.orderNew.advanceTooBig') }}</p> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!valid() || save.isPending()" (click)="submit()">{{ tr('common.saveAmount', { amount: fmt.money(total()) }) }}</button></div>
  `,
})
export class OrderNewPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);

  /** Client déjà choisi (`?client=`), depuis sa fiche. */
  readonly client = input<string>();

  protected readonly kind = signal<'eggs' | 'birds'>('birds');
  protected readonly whoOptions: Option<'known' | 'new'>[] = [{ value: 'known', label: tr('pages.orderNew.existing') }, { value: 'new', label: tr('pages.orderNew.new') }];
  protected readonly sexes: Option<'MIXED' | 'MALE' | 'FEMALE'>[] = [{ value: 'MIXED', label: tr('pages.orderNew.mixed') }, { value: 'MALE', label: tr('pages.orderNew.males') }, { value: 'FEMALE', label: tr('pages.orderNew.females') }];
  protected readonly who = signal<'known' | 'new'>('known');
  protected readonly search = signal('');
  protected readonly customerId = linkedSignal<string | null>(() => this.client() ?? null);
  protected readonly newName = signal('');
  protected readonly newPhone = signal('');
  protected readonly channelId = signal<string | null>(null);
  protected readonly breedId = signal<string | null>(null);
  protected readonly articleKey = signal<string | null>(null);
  protected readonly wantedOn = signal<LocalDate>(addDays(this.fmt.today(), 7));
  protected readonly qty = signal(5);
  protected readonly sex = signal<'MIXED' | 'MALE' | 'FEMALE'>('MIXED');
  protected readonly methodId = signal<string | null>(null);
  /** 0 : aucune avance ; -1 : montant libre. */
  protected readonly deposit = signal<number | null>(0);
  protected readonly otherDeposit = signal('');
  /** qty par source (lot ou chargement) : id → quantité choisie. */
  protected readonly selections = signal<Record<string, number>>({});

  protected readonly customers = customersQuery(() => this.search());
  private readonly channels = channelsQuery();
  private readonly breeds = breedsQuery();
  private readonly brackets = bracketsQuery();
  private readonly methods = methodsQuery();
  private readonly allPrices = query<PriceItemDto[]>(() => ['prices'], () => '/prices');
  private readonly lotsQuery = query<RearingLot[]>(() => ['lots-active', this.breedId()], () => this.kind() === 'birds' && this.breedId() ? '/rearing-lots' : null);
  private readonly batchesQuery = query<IncubationBatch[]>(() => ['batches-open'], () => this.kind() === 'birds' ? '/batches' : null, () => ({ open: '1' }));
  private readonly price = query<{ unitPriceMinor: number | null }>(
    () => ['price', this.breedId(), this.articleKey(), this.derivedDate()],
    () => (this.article() && this.breedId() ? '/price' : null),
    () => ({ breedId: this.breedId(), product: this.article()?.product, ageBracketId: this.article()?.ageBracketId, date: this.derivedDate() }),
  );

  private readonly allArticles = computed(() => articlesFrom(this.brackets.data() ?? []));
  protected readonly article = computed(() => this.allArticles().find((a) => a.key === this.articleKey()) ?? null);

  protected readonly enrichedArticles = computed(() => {
    const prices = this.allPrices.data() ?? [];
    const bid = this.breedId();
    const resolve = (a: { product: string; ageBracketId: string | null }) =>
      prices.find((x) => x.breedId === bid && x.product === a.product && x.ageBracketId === a.ageBracketId && x.sex === 'MIXED')?.unitPriceMinor
      ?? prices.find((x) => x.breedId === null && x.product === a.product && x.ageBracketId === a.ageBracketId && x.sex === 'MIXED')?.unitPriceMinor
      ?? null;
    return this.allArticles()
      .filter((a) => this.kind() === 'birds' ? a.product === 'BIRD' : a.product !== 'BIRD')
      .map((a) => ({ ...a, unitPriceMinor: resolve(a) }))
      .filter((a) => a.unitPriceMinor !== null);
  });

  /** Lots actifs ayant des sujets dans la tranche d'âge sélectionnée. */
  protected readonly lotSources = computed(() => {
    const bid = this.breedId();
    const bkId = this.article()?.ageBracketId;
    const bk = this.brackets.data()?.find((b) => b.id === bkId);
    return (this.lotsQuery.data() ?? [])
      .filter((l) => l.status === 'ACTIVE' && l.breedId === bid
        && (!bk || (l.ageDays >= bk.minDays && (bk.maxDays == null || l.ageDays <= bk.maxDays))))
      .map((l) => ({ id: l.id, label: l.code, available: Math.max(0, l.current - l.reserved), date: this.fmt.today() as LocalDate }))
      .filter((l) => l.available > 0);
  });

  /**
   * Chargements en couveuse de la race — pertinents seulement pour la première tranche (minDays < 7),
   * car les éclosions produisent des poussins d'un jour.
   */
  protected readonly batchSources = computed(() => {
    const bk = this.brackets.data()?.find((b) => b.id === this.article()?.ageBracketId);
    if (!bk || bk.minDays > 1) return [];
    const sel = this.selections();
    const sorted = (this.batchesQuery.data() ?? [])
      .filter((b) => b.breedId === this.breedId() && b.status === 'INCUBATING')
      .map((b) => ({ id: b.id, label: tr('pages.orderNew.batch', { code: b.code }), available: Math.max(0, (b.expectedChicks?.value ?? 0) - b.reservedChicks), date: b.calendar.transferOn as LocalDate }))
      .filter((b) => b.available > 0)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    // FIFO : le chargement i est disponible seulement si les i-1 précédents sont entièrement alloués.
    return sorted.map((b, i) => ({
      ...b,
      locked: sorted.slice(0, i).some((prev) => (sel[prev.id] ?? 0) < prev.available),
    }));
  });

  protected readonly totalQty = computed(() => {
    const sel = this.selections();
    const lots = this.lotSources().reduce((sum, s) => sum + (sel[s.id] ?? 0), 0);
    // Les chargements verrouillés ne comptent pas (leur stepper est à max=0).
    const batches = this.batchSources().reduce((sum, s) => sum + (s.locked ? 0 : (sel[s.id] ?? 0)), 0);
    return lots + batches;
  });

  /** Vrai dès qu'au moins un chargement non verrouillé est sélectionné. */
  protected readonly hasBatchSelection = computed(() =>
    this.batchSources().some((b) => !b.locked && (this.selections()[b.id] ?? 0) > 0),
  );

  /**
   * Date de livraison finale :
   * - chargements sélectionnés (non verrouillés) → max des transferOn
   * - lots dispo ou œufs → valeur du champ date (wantedOn)
   */
  protected readonly derivedDate = computed((): LocalDate => {
    const sel = this.selections();
    const selectedBatches = this.batchSources().filter((b) => !b.locked && (sel[b.id] ?? 0) > 0);
    if (selectedBatches.length) return selectedBatches.map((b) => b.date).sort().at(-1)! as LocalDate;
    return this.wantedOn();
  });

  protected readonly effectiveQty = computed(() => this.kind() === 'birds' ? this.totalQty() : this.qty());
  protected readonly unit = computed(() => this.price.data()?.unitPriceMinor ?? null);
  protected readonly total = computed(() => (this.unit() ?? 0) * this.effectiveQty());
  protected readonly depositOptions: Option<number | null>[] = [{ value: 0, label: tr('pages.orderNew.noneAdvance') }, { value: 1, label: tr('pages.orderNew.allPaid') }, { value: -1, label: tr('pages.orderNew.part') }];
  protected readonly depositMinor = computed(() => (this.deposit() === 1 ? this.total() : this.deposit() === -1 ? (this.fmt.parseMoney(this.otherDeposit()) ?? 0) : 0));
  private readonly picked = query<Customer>(() => ['customer', this.client()], () => (this.client() ? `/customers/${this.client()}` : null), () => ({ includeOrders: false }));
  /** Le client venu de sa fiche reste visible, même hors des premiers résultats. */
  protected readonly shownCustomers = computed(() => {
    const list = this.customers.data()?.slice(0, 5) ?? [];
    const own = this.picked.data();
    return own && !this.search() && !list.some((c) => c.id === own.id) ? [own, ...list] : list;
  });
  protected readonly showSex = computed(() => {
    if (this.kind() !== 'birds') return false;
    const bracket = this.brackets.data()?.find((b) => b.id === this.article()?.ageBracketId);
    return (bracket?.minDays ?? 0) >= 60;
  });
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly channelOptions = computed<Option<string | null>[]>(() => (this.channels.data() ?? []).filter((c) => c.active).map((c) => ({ value: c.id, label: serverText(c.label) })));
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: serverText(m.label) })));
  protected readonly valid = computed(() => {
    const clientOk = this.who() === 'known' ? !!this.customerId() : !!this.newName().trim();
    const qtyOk = this.effectiveQty() > 0;
    return clientOk && qtyOk && !!this.article() && this.unit() !== null
      && this.depositMinor() <= this.total() && (this.deposit() !== -1 || this.depositMinor() > 0);
  });

  protected readonly save = command((api, body: unknown) => api.post<Order>('/orders', body), { success: (o) => tr('pages.orderNew.done', { code: o.code }) });

  /** Quantité choisie pour une source. */
  sel(id: string): number { return this.selections()[id] ?? 0; }
  setSel(id: string, v: number) { this.selections.update((s) => ({ ...s, [id]: v })); }

  setKind(k: 'eggs' | 'birds') {
    this.kind.set(k);
    this.articleKey.set(null);
    this.selections.set({});
  }

  constructor() {
    effect(() => { const b = this.breeds.data(); if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id); });
    effect(() => {
      const first = this.enrichedArticles()[0];
      if (first && !this.enrichedArticles().find((a) => a.key === this.articleKey())) this.articleKey.set(first.key);
    });
    effect(() => { this.articleKey(); this.breedId(); this.selections.set({}); this.sex.set('MIXED'); });
    effect(() => { const m = this.methods.data(); if (m?.length && !this.methodId()) this.methodId.set(m.find((x) => x.code === 'WAVE')?.id ?? m[0]!.id); });
  }

  submit() {
    const a = this.article()!;
    const dep = this.depositMinor();
    this.save.mutate(
      {
        ...(this.who() === 'known'
          ? { customerId: this.customerId() }
          : { newCustomer: { name: this.newName().trim(), phone: this.newPhone().trim() || undefined, channelId: this.channelId() ?? undefined } }),
        wantedOn: this.derivedDate(),
        lines: [{ breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: this.showSex() ? this.sex() : 'MIXED', quantity: this.effectiveQty() }],
        deposit: dep > 0 ? { amountMinor: dep, methodId: this.methodId() } : undefined,
      },
      { onSuccess: (o) => void this.router.navigate(['/ventes/commandes', o.id], { replaceUrl: true }) },
    );
  }
}
