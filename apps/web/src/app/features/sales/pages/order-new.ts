import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { AvailabilityRow, Order } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, ForecastChip, PageHeader, Segmented, Stepper, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, channelsQuery, customersQuery, methodsQuery } from '../data-access/sales';

/** Maquette « Commande » : client, article, date, quantité, acompte. */
@Component({
  selector: 'gg-order-new',
  imports: [FormsModule, Chips, ForecastChip, PageHeader, Segmented, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Nouvelle commande" />
    <div class="page !pb-40">
      <h2 class="section-title !mt-2">Client</h2>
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

      <h2 class="section-title">Article</h2>
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />
      <div class="-mx-4 mt-3 overflow-x-auto px-4 pb-1"><gg-chips [options]="articleOptions()" [(value)]="articleKey" label="Article" /></div>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <div><label class="label" for="d">Pour le</label><input id="d" type="date" class="field" [min]="fmt.today()" [ngModel]="wantedOn()" (ngModelChange)="wantedOn.set($event)" /></div>
        <div class="flex flex-col justify-end pb-3 text-right"><span class="tnum text-[17px] font-semibold">{{ unit() !== null ? fmt.money(unit()) : '—' }}</span><span class="hint">{{ article()?.product === 'BIRD' ? 'le sujet' : 'l’œuf' }}</span></div>
      </div>
      <div class="card mt-3 flex items-center justify-between"><span class="font-medium">Quantité</span><gg-stepper [(value)]="qty" [min]="1" label="Quantité" /></div>
      @if (avail(); as a) {
        <p class="mt-2 flex items-center gap-2 px-1 text-[14px]" [class.text-soon]="qty() > a.available" [class.text-text]="qty() <= a.available">
          @if (a.includesForecast) { <gg-forecast /> }
          {{ a.includesForecast ? '≈ ' : '' }}{{ a.available }} disponibles à cette date{{ qty() > a.available ? ' : le reste ira en liste d’attente' : '' }}
        </p>
      }

      <h2 class="section-title">Paiement</h2>
      <gg-segmented [options]="methodOptions()" [(value)]="methodId" label="Moyen de paiement" />
      <span class="label mt-4">Acompte</span>
      <gg-chips [options]="depositOptions()" [(value)]="deposit" label="Acompte" />
      <div class="card mt-3"><dl class="dl"><dt>Total</dt><dd>{{ fmt.money(total()) }}</dd><dt>Reste à payer</dt><dd class="text-soon">{{ fmt.money(total() - (deposit() ?? 0)) }}</dd></dl></div>
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!valid() || save.isPending()" (click)="submit()">Enregistrer · {{ fmt.money(total()) }}</button></div>
  `,
})
export class OrderNewPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  protected readonly who = signal<'known' | 'new' | null>('known');
  protected readonly search = signal('');
  protected readonly customerId = signal<string | null>(null);
  protected newName = '';
  protected newPhone = '';
  protected readonly channelId = signal<string | null>(null);
  protected readonly breedId = signal<string | null>(null);
  protected readonly articleKey = signal<string | null>(null);
  protected readonly wantedOn = signal<LocalDate>(addDays(this.fmt.today(), 7));
  protected readonly qty = signal(5);
  protected readonly methodId = signal<string | null>(null);
  protected readonly deposit = signal<number | null>(0);

  protected readonly customers = customersQuery(() => this.search());
  private readonly channels = channelsQuery();
  private readonly breeds = breedsQuery();
  private readonly brackets = bracketsQuery();
  private readonly methods = methodsQuery();
  private readonly price = query<{ unitPriceMinor: number | null }>(() => ['price', this.breedId(), this.articleKey(), this.wantedOn()], () => (this.article() && this.breedId() ? '/price' : null), () => ({ breedId: this.breedId(), product: this.article()?.product, ageBracketId: this.article()?.ageBracketId, date: this.wantedOn() }));
  private readonly availability = query<AvailabilityRow[]>(() => ['availability', this.breedId(), this.wantedOn()], () => (this.breedId() ? '/availability' : null), () => ({ breedId: this.breedId(), date: this.wantedOn() }));

  protected readonly channelOptions = computed<Option<string | null>[]>(() => (this.channels.data() ?? []).filter((c) => c.active).slice(0, 4).map((c) => ({ value: c.id, label: c.label })));
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly articles = computed(() => articlesFrom(this.brackets.data() ?? []));
  protected readonly articleOptions = computed<Option<string | null>[]>(() => this.articles().map((a) => ({ value: a.key, label: a.label })));
  protected readonly article = computed(() => this.articles().find((a) => a.key === this.articleKey()) ?? null);
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).slice(0, 3).map((m) => ({ value: m.id, label: m.label.replace('Orange Money', 'Orange M.') })));
  protected readonly unit = computed(() => this.price.data()?.unitPriceMinor ?? null);
  protected readonly total = computed(() => (this.unit() ?? 0) * this.qty());
  protected readonly half = computed(() => Math.round(this.total() / 2 / 500) * 500);
  protected readonly depositOptions = computed<Option<number | null>[]>(() => [{ value: 0, label: 'Aucun' }, ...(this.half() > 0 ? [{ value: this.half(), label: this.fmt.amount(this.half()) }] : []), { value: this.total(), label: 'Tout' }]);
  protected readonly avail = computed(() => (this.availability.data() ?? []).find((r) => r.product === this.article()?.product && r.ageBracketId === this.article()?.ageBracketId) ?? null);
  protected readonly valid = computed(() => (this.who() === 'known' ? !!this.customerId() : true) && !!this.article() && this.unit() !== null && this.qty() > 0);

  protected readonly save = command((api, body: unknown) => api.post<Order>('/orders', body), { success: (o) => `Commande ${o.code} enregistrée` });

  constructor() {
    effect(() => { const b = this.breeds.data(); if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id); });
    effect(() => { const a = this.articles(); if (a.length && !this.articleKey()) this.articleKey.set(a[0]!.key); });
    effect(() => { const m = this.methods.data(); if (m?.length && !this.methodId()) this.methodId.set(m.find((x) => x.code === 'WAVE')?.id ?? m[0]!.id); });
  }

  submit() {
    const a = this.article()!;
    const dep = this.deposit() ?? 0;
    this.save.mutate(
      {
        ...(this.who() === 'known' ? { customerId: this.customerId() } : { newCustomer: { name: this.newName.trim(), phone: this.newPhone.trim() || undefined, channelId: this.channelId() ?? undefined } }),
        wantedOn: this.wantedOn(),
        lines: [{ breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', quantity: this.qty() }],
        deposit: dep > 0 ? { amountMinor: dep, methodId: this.methodId() } : undefined,
      },
      { onSuccess: (o) => void this.router.navigate(['/ventes/commandes', o.id], { replaceUrl: true }) },
    );
  }
}
