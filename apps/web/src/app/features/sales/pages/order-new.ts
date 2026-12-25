import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { IncubationBatch, Order, PriceItemDto, RearingLot } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, ForecastChip, Icon, PageHeader, Segmented, Stepper, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, channelsQuery, customersQuery, methodsQuery } from '../data-access/sales';

@Component({
  selector: 'gg-order-new',
  imports: [FormsModule, Chips, ForecastChip, Icon, PageHeader, Segmented, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Nouvelle commande" />
    <div class="page !pb-40">

      <!-- Produit -->
      <div class="grid grid-cols-2 gap-3 mt-2" role="radiogroup" aria-label="Produit">
        <button type="button" role="radio" class="choice !items-center !py-4 !text-center" [attr.aria-checked]="kind() === 'birds'" (click)="setKind('birds')">
          <b>Sujets</b><span class="hint">Poussins</span>
        </button>
        <button type="button" role="radio" class="choice !items-center !py-4 !text-center" [attr.aria-checked]="kind() === 'eggs'" (click)="setKind('eggs')">
          <b>Œufs</b>
        </button>
      </div>

      <!-- Race -->
      <h2 class="section-title">Race</h2>
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />

      <!-- Article -->
      <h2 class="section-title">Article</h2>
      <select class="field" [ngModel]="articleKey()" (ngModelChange)="articleKey.set($event)" aria-label="Article">
        @for (a of enrichedArticles(); track a.key) {
          <option [value]="a.key">{{ a.label }}{{ a.unitPriceMinor !== null ? ' — ' + fmt.money(a.unitPriceMinor) : '' }}</option>
        }
      </select>

      <!-- Sources (sujets seulement) -->
      @if (kind() === 'birds') {
        @if (lotSources().length) {
          <h2 class="section-title">Lots en élevage</h2>
          <div class="card-flush">
            @for (s of lotSources(); track s.id) {
              <div class="row !min-h-14">
                <span class="row-main"><b class="block">{{ s.label }}</b><span class="row-sub">{{ s.available }} sujets disponibles</span></span>
                <gg-stepper [value]="sel(s.id)" (valueChange)="setSel(s.id, $event)" [min]="0" [max]="s.available" label="Quantité" />
              </div>
            }
          </div>
        }
        @if (batchSources().length) {
          <h2 class="section-title">Éclosions à venir</h2>
          <div class="card-flush">
            @for (s of batchSources(); track s.id) {
              <div class="row !min-h-14" [class.opacity-40]="s.locked">
                <span class="row-main">
                  <b class="block text-[13px]">{{ s.label }}</b>
                  @if (!s.locked) { <gg-forecast /> }
                  <span class="block text-[12px] text-text mt-1">
                    @if (s.locked) { Remplir le chargement précédent d'abord }
                    @else { env. {{ s.available }} poussins · éclosion vers le {{ fmt.day(s.date, { relative: false }) }} }
                  </span>
                </span>
                <gg-stepper [value]="sel(s.id)" (valueChange)="setSel(s.id, $event)" [min]="0" [max]="s.locked ? 0 : s.available" label="Quantité" />
              </div>
            }
          </div>
        }
        @if (!lotSources().length && !batchSources().length && article()) {
          <p class="mt-3 px-1 text-[14px] text-text">Aucun lot ni éclosion disponible pour cet article.</p>
        }
        @if (totalQty() > 0) {
          <div class="card mt-3 flex items-center justify-between">
            <span class="font-medium">Total</span>
            <span class="tnum font-semibold">{{ totalQty() }} sujets</span>
          </div>
        }
        @if (showSex() && totalQty() > 0) {
          <div class="mt-3"><span class="label">Sexe</span>
            <gg-segmented [options]="[{ value: 'MIXED', label: 'Mixte' }, { value: 'MALE', label: 'Mâles' }, { value: 'FEMALE', label: 'Femelles' }]" [(value)]="sex" label="Sexe" />
          </div>
        }
      }

      <!-- Date de livraison -->
      @if (kind() === 'eggs' || (kind() === 'birds' && !hasBatchSelection())) {
        <div class="mt-4">
          <label class="label" for="on-date">Date de livraison</label>
          <input id="on-date" type="date" class="field" [min]="fmt.today()" [ngModel]="wantedOn()" (ngModelChange)="wantedOn.set($event)" />
        </div>
      }
      @if (kind() === 'birds' && hasBatchSelection()) {
        <div class="card mt-3 flex items-center justify-between">
          <span class="font-medium text-forecast">Livraison prévue</span>
          <span class="tnum font-semibold">{{ fmt.day(derivedDate(), { relative: false }) }}</span>
        </div>
      }

      <!-- Quantité (œufs seulement) -->
      @if (kind() === 'eggs') {
        <div class="card mt-3 flex items-center justify-between"><span class="font-medium">Quantité</span><gg-stepper [(value)]="qty" [min]="1" label="Quantité" /></div>
      }

      <!-- Client -->
      <h2 class="section-title">Client</h2>
      <gg-segmented [options]="[{ value: 'known', label: 'Connu' }, { value: 'new', label: 'Nouveau' }]" [(value)]="who" label="Client" />
      @if (who() === 'known') {
        <input class="field mt-3" placeholder="Nom ou téléphone" [ngModel]="search()" (ngModelChange)="search.set($event)" aria-label="Chercher un client" />
        <div class="mt-2 flex flex-col gap-2">
          @for (c of customers.data()?.slice(0, 5); track c.id) {
            <button type="button" role="radio" class="choice !flex-row !items-center" [attr.aria-checked]="customerId() === c.id" (click)="customerId.set(c.id)">
              <span class="flex-1"><b class="block">{{ c.name }}</b><span class="hint">{{ c.phone ?? 'sans téléphone' }}{{ c.channelLabel ? ' · ' + c.channelLabel : '' }}</span></span>
              @if (c.balanceMinor > 0) { <span class="text-[13px] text-soon">doit {{ fmt.money(c.balanceMinor) }}</span> }
            </button>
          }
        </div>
      } @else {
        <div class="mt-3 flex flex-col gap-3">
          <input class="field" placeholder="Nom" [(ngModel)]="newName" aria-label="Nom du client" />
          <input class="field" placeholder="Téléphone" inputmode="tel" [(ngModel)]="newPhone" aria-label="Téléphone du client" />
          <span class="label !mb-0">Comment vous a-t-il connu ?</span>
          <gg-chips [options]="channelOptions()" [(value)]="channelId" label="Origine" />
        </div>
      }

      <!-- Paiement -->
      <h2 class="section-title">Paiement</h2>
      <gg-segmented [options]="methodOptions()" [(value)]="methodId" label="Moyen de paiement" />
      <span class="label mt-4">Acompte</span>
      <gg-chips [options]="depositOptions()" [(value)]="deposit" label="Acompte" />
      <div class="card mt-3">
        <dl class="dl">
          <dt>Prix unitaire</dt><dd class="tnum">{{ unit() !== null ? fmt.money(unit()) : '—' }}</dd>
          <dt>Total</dt><dd class="tnum font-semibold">{{ fmt.money(total()) }}</dd>
          <dt>Reste à payer</dt><dd class="tnum text-soon">{{ fmt.money(total() - (deposit() ?? 0)) }}</dd>
        </dl>
      </div>
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!valid() || save.isPending()" (click)="submit()">
        Enregistrer · {{ fmt.money(total()) }}
      </button>
    </div>
  `,
})
export class OrderNewPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);

  protected readonly kind = signal<'eggs' | 'birds'>('birds');
  protected readonly who = signal<'known' | 'new'>('known');
  protected readonly search = signal('');
  protected readonly customerId = signal<string | null>(null);
  protected newName = '';
  protected newPhone = '';
  protected readonly channelId = signal<string | null>(null);
  protected readonly breedId = signal<string | null>(null);
  protected readonly articleKey = signal<string | null>(null);
  protected readonly wantedOn = signal<LocalDate>(addDays(this.fmt.today(), 7));
  protected readonly qty = signal(5);
  protected readonly sex = signal<'MIXED' | 'MALE' | 'FEMALE'>('MIXED');
  protected readonly methodId = signal<string | null>(null);
  protected readonly deposit = signal<number | null>(0);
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
      .map((b) => ({ id: b.id, label: `Chargement ${b.code}`, available: Math.max(0, (b.expectedChicks?.value ?? 0) - b.reservedChicks), date: b.calendar.transferOn as LocalDate }))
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
  protected readonly half = computed(() => Math.round(this.total() / 2 / 500) * 500);
  protected readonly depositOptions = computed<Option<number | null>[]>(() => [
    { value: 0, label: 'Aucun' },
    ...(this.half() > 0 ? [{ value: this.half(), label: this.fmt.amount(this.half()) }] : []),
    ...(this.total() > 0 ? [{ value: this.total(), label: 'Tout' }] : []),
  ]);
  protected readonly showSex = computed(() => {
    if (this.kind() !== 'birds') return false;
    const bracket = this.brackets.data()?.find((b) => b.id === this.article()?.ageBracketId);
    return (bracket?.minDays ?? 0) >= 60;
  });
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly channelOptions = computed<Option<string | null>[]>(() => (this.channels.data() ?? []).filter((c) => c.active).slice(0, 4).map((c) => ({ value: c.id, label: c.label })));
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).slice(0, 3).map((m) => ({ value: m.id, label: m.label.replace('Orange Money', 'Orange M.') })));
  protected readonly valid = computed(() => {
    const clientOk = this.who() === 'known' ? !!this.customerId() : !!this.newName.trim();
    const qtyOk = this.effectiveQty() > 0;
    return clientOk && qtyOk && !!this.article() && this.unit() !== null;
  });

  protected readonly save = command((api, body: unknown) => api.post<Order>('/orders', body), { success: (o) => `Commande ${o.code} enregistrée` });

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
    const dep = this.deposit() ?? 0;
    this.save.mutate(
      {
        ...(this.who() === 'known'
          ? { customerId: this.customerId() }
          : { newCustomer: { name: this.newName.trim(), phone: this.newPhone.trim() || undefined, channelId: this.channelId() ?? undefined } }),
        wantedOn: this.derivedDate(),
        lines: [{ breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: this.showSex() ? this.sex() : 'MIXED', quantity: this.effectiveQty() }],
        deposit: dep > 0 ? { amountMinor: dep, methodId: this.methodId() } : undefined,
      },
      { onSuccess: (o) => void this.router.navigate(['/ventes/commandes', o.id], { replaceUrl: true }) },
    );
  }
}
