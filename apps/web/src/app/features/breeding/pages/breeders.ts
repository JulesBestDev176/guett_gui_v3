import { estimateHatchDate, type PurchaseAgeUnit } from '../data-access/purchase-age';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Chips, DateField, Icon, PageHeader, Segmented, SelectField, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-breeders',
  imports: [Art, Chips, DateField, Icon, PageHeader, RouterLink, Segmented, SelectField, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Reproducteurs" backTo="/elevage" />
    <div class="page">
      @if (visiblePools().length) {
        <section class="hero mb-3">
          <gg-art name="hens" [size]="84" class="hero-art" />
          <p class="hero-value">{{ fmt.number(males() + females()) }} <small>sujets</small></p>
          <p class="hero-sub">{{ males() }} coq{{ males() > 1 ? 's' : '' }} et {{ females() }} poule{{ females() > 1 ? 's' : '' }}</p>
        </section>
      }
      @if (raceTabs().length > 1) {
        <gg-segmented [options]="raceTabs()" [(value)]="selectedRace" label="Race des reproducteurs" [scrollable]="true" />
      }
      @if (pools.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (p of visiblePools(); track p.id) {
            <a [routerLink]="['/reproducteurs', p.id]" class="row">
              <span class="tile"><gg-art name="hen" [size]="31" /></span>
              <span class="row-main">
                <b class="row-title block">{{ breed(p.breedId)?.name ?? '' }}</b>
                <span class="row-sub block">{{ p.males }} coq{{ p.males !== 1 ? 's' : '' }} · {{ p.females }} poule{{ p.females !== 1 ? 's' : '' }}</span>
              </span>
              @if (p.noMale) { <span class="badge badge-soon">Sans coq</span> }
              @else if (ratioLabel(p); as r) { <span class="badge" [class.badge-good]="p.ratioStatus === 'OK'" [class.badge-soon]="p.ratioStatus !== 'OK'">{{ r }}</span> }
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
          @empty { <gg-state title="Aucun reproducteur" message="Ajoutez vos coqs et vos poules pour commencer." icon="hen" /> }
        </div>
        @if (session.canWrite()) {
          <button class="btn btn-soft mt-3 w-full" (click)="openAdd()"><gg-icon name="plus" [size]="20" />Ajouter des reproducteurs</button>
        }
      }
    </div>
    <gg-sheet [(open)]="adding" title="Ajouter des reproducteurs">
      <gg-select-field class="mb-3" label="Race" icon="hen" [options]="breedOptions()" [(value)]="breedId" />
      <gg-chips [options]="origins" [value]="addType" (valueChange)="addType = $event ?? addType" label="Origine" />
      <gg-date-field class="mt-3" [label]="addType === 'PURCHASE' ? 'Date d’achat' : 'Date d’éclosion'" [(value)]="addDate" [max]="fmt.today()" />
      @if (addType === 'PURCHASE') {
        <div class="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-2">
          <gg-text-field label="Âge à l’achat" inputmode="numeric" [value]="purchaseAge === null ? '' : '' + purchaseAge" (valueChange)="purchaseAge = $event.trim() === '' ? null : +$event" [error]="estimatedHatchDate() === null ? 'Un nombre entier' : null" [hint]="purchaseAge === null ? 'Facultatif' : null" />
          <gg-select-field label="Unité" [options]="ageUnits" [value]="purchaseAgeUnit" (valueChange)="purchaseAgeUnit = $any($event)" />
        </div>
      }
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">Coqs</span><gg-stepper [(value)]="malesToAdd" label="Coqs" /></div>
        <div class="row"><span class="row-main row-title">Poules</span><gg-stepper [(value)]="femalesToAdd" label="Poules" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!breedId || !addDate || addDate > fmt.today() || (addType === 'PURCHASE' && estimatedHatchDate() === null) || (malesToAdd() + femalesToAdd() < 1) || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? 'Enregistrement…' : 'Ajouter' }}
      </button>
    </gg-sheet>
  `,
})
export class BreedersPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly selectedRace = signal<string | null>('');
  protected readonly raceTabs = computed(() => [{ value: '', label: 'Toutes' },
    ...(this.breeds.data() ?? []).map((breed) => ({ value: breed.id, label: breed.name }))]);
  protected readonly visiblePools = computed(() => (this.pools.data() ?? [])
    .filter((pool) => !this.selectedRace() || pool.breedId === this.selectedRace()));
  protected readonly males = computed(() => this.visiblePools().reduce((a, p) => a + p.males, 0));
  protected readonly females = computed(() => this.visiblePools().reduce((a, p) => a + p.females, 0));
  protected readonly breedOptions = computed(() => (this.breeds.data() ?? []).filter((b) => b.active).map((b) => ({ value: b.id, label: b.name })));
  protected readonly origins: Option<'PURCHASE' | 'BORN'>[] = [{ value: 'PURCHASE', label: 'Achat' }, { value: 'BORN', label: 'Nés ici' }];
  protected readonly ageUnits = [{ value: 'days', label: 'Jours' }, { value: 'months', label: 'Mois' }];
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
    { success: () => 'Ajouté' },
  );

  ratioLabel(p: BreederPool): string {
    if (p.ratioStatus === null) return '';
    if (p.ratioStatus === 'TOO_MANY_MALES') return 'Trop de coqs';
    if (p.ratioStatus === 'TOO_FEW_MALES') return 'Peu de coqs';
    return 'Bon';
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
