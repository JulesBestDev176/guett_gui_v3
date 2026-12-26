import { estimateHatchDate, type PurchaseAgeUnit } from '../data-access/purchase-age';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, Icon, PageHeader, Segmented, SelectField, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-breeders',
  imports: [Art, Chips, DateField, Icon, PageHeader, RouterLink, Segmented, SelectField, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.breeders')" backTo="/elevage" />
    <div class="page">
      @if (visiblePools().length) {
        <section class="hero mb-3">
          <gg-art name="hens" [size]="84" class="hero-art" />
          <p class="hero-value">{{ fmt.number(males() + females()) }} <small>{{ tr('common.birds') }}</small></p>
          <p class="hero-sub">{{ tr('common.both', { males: tr('count.rooster', { count: males() }), females: tr('count.hen', { count: females() }) }) }}</p>
        </section>
      }
      @if (raceTabs().length > 1) {
        <gg-segmented [options]="raceTabs()" [(value)]="selectedRace" [label]="tr('pages.breeders.breedsLabel')" [scrollable]="true" />
      }
      @if (pools.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (p of visiblePools(); track p.id) {
            <a [routerLink]="['/reproducteurs', p.id]" class="row">
              <span class="tile"><gg-art name="hen" [size]="31" /></span>
              <span class="row-main">
                <b class="row-title block">{{ breed(p.breedId)?.name ?? '' }}</b>
                <span class="row-sub block">{{ tr('count.rooster', { count: p.males }) }} · {{ tr('count.hen', { count: p.females }) }}</span>
              </span>
              @if (p.noMale) { <span class="badge badge-soon">{{ tr('common.noRooster') }}</span> }
              @else if (ratioLabel(p); as r) { <span class="badge" [class.badge-good]="p.ratioStatus === 'OK'" [class.badge-soon]="p.ratioStatus !== 'OK'">{{ r }}</span> }
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
          @empty { <gg-state [title]="tr('common.none')" [message]="tr('common.noneHint')" icon="hen" /> }
        </div>
        @if (session.canWrite()) {
          <button class="btn btn-soft mt-3 w-full" (click)="openAdd()"><gg-icon name="plus" [size]="20" />{{ tr('common.addBreeders') }}</button>
        }
      }
    </div>
    <gg-sheet [(open)]="adding" [title]="tr('common.addBreeders')">
      <gg-select-field class="mb-3" [label]="tr('common.breed')" icon="hen" [options]="breedOptions()" [(value)]="breedId" />
      <gg-chips [options]="origins" [value]="addType" (valueChange)="addType = $event ?? addType" [label]="tr('common.origin')" />
      <gg-date-field class="mt-3" [label]="addType === 'PURCHASE' ? tr('common.boughtOn') : tr('common.hatchedOn')" [(value)]="addDate" [max]="fmt.today()" />
      @if (addType === 'PURCHASE') {
        <div class="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-2">
          <gg-text-field [label]="tr('common.ageAtPurchase')" inputmode="numeric" [value]="purchaseAge === null ? '' : '' + purchaseAge" (valueChange)="purchaseAge = $event.trim() === '' ? null : +$event" [error]="estimatedHatchDate() === null ? tr('common.wholeNumber') : null" [hint]="purchaseAge === null ? tr('common.optional') : null" />
          <gg-select-field [label]="tr('common.unit')" [options]="ageUnits" [value]="purchaseAgeUnit" (valueChange)="purchaseAgeUnit = $any($event)" />
        </div>
      }
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">{{ tr('common.roosters') }}</span><gg-stepper [(value)]="malesToAdd" [label]="tr('common.roosters')" /></div>
        <div class="row"><span class="row-main row-title">{{ tr('common.hens') }}</span><gg-stepper [(value)]="femalesToAdd" [label]="tr('common.hens')" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!breedId || !addDate || addDate > fmt.today() || (addType === 'PURCHASE' && estimatedHatchDate() === null) || (malesToAdd() + femalesToAdd() < 1) || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? tr('common.saving') : tr('common.add') }}
      </button>
    </gg-sheet>
  `,
})
export class BreedersPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly selectedRace = signal<string | null>('');
  protected readonly raceTabs = computed(() => [{ value: '', label: tr('common.all') },
    ...(this.breeds.data() ?? []).map((breed) => ({ value: breed.id, label: breed.name }))]);
  protected readonly visiblePools = computed(() => (this.pools.data() ?? [])
    .filter((pool) => !this.selectedRace() || pool.breedId === this.selectedRace()));
  protected readonly males = computed(() => this.visiblePools().reduce((a, p) => a + p.males, 0));
  protected readonly females = computed(() => this.visiblePools().reduce((a, p) => a + p.females, 0));
  protected readonly breedOptions = computed(() => (this.breeds.data() ?? []).filter((b) => b.active).map((b) => ({ value: b.id, label: b.name })));
  protected readonly origins: Option<'PURCHASE' | 'BORN'>[] = [{ value: 'PURCHASE', label: tr('common.purchase') }, { value: 'BORN', label: tr('common.bornHere') }];
  protected readonly ageUnits = [{ value: 'days', label: tr('common.days') }, { value: 'months', label: tr('common.months') }];
  protected readonly adding = signal(false);
  protected breedId = '';
  protected addType: 'PURCHASE' | 'BORN' = 'PURCHASE';
  protected purchaseAge: number | null = null;
  protected purchaseAgeUnit: PurchaseAgeUnit = 'days';
  protected addDate = this.fmt.today();
  protected readonly malesToAdd = signal(0);
  protected readonly femalesToAdd = signal(0);
  protected readonly addCmd = command(
    (api, body: { date: string; type: 'PURCHASE' | 'BORN'; males: number; females: number; hatchedOn?: string }) => api.post(`/breeds/${this.breedId}/breeder-pool/add`, body),
    { success: () => tr('common.added') },
  );

  ratioLabel(p: BreederPool): string {
    if (p.ratioStatus === null) return '';
    if (p.ratioStatus === 'TOO_MANY_MALES') return tr('common.tooManyRoosters');
    if (p.ratioStatus === 'TOO_FEW_MALES') return tr('common.fewRoosters');
    return tr('common.good');
  }

  breed(id: string): Breed | undefined {
    return this.breeds.data()?.find((b) => b.id === id);
  }

  openAdd() {
    this.breedId = this.breeds.data()?.find((breed) => breed.active)?.id ?? '';
    this.purchaseAge = null; this.purchaseAgeUnit = 'days'; this.malesToAdd.set(0);
    this.femalesToAdd.set(0);
    this.addDate = this.fmt.today();
    this.adding.set(true);
  }

  protected estimatedHatchDate() {
    return estimateHatchDate(this.addDate, this.purchaseAge, this.purchaseAgeUnit);
  }

  add() {
    if (!this.addDate || this.addDate > this.fmt.today() || (this.addType === 'PURCHASE' && this.estimatedHatchDate() === null)) return;
    this.addCmd.mutate(
      { date: this.addDate, type: this.addType, males: this.malesToAdd(), females: this.femalesToAdd(), hatchedOn: this.addType === 'PURCHASE' ? this.estimatedHatchDate() ?? undefined : undefined },
      { onSuccess: () => { this.adding.set(false); } },
    );
  }
}
