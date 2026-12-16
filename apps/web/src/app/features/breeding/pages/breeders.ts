import { estimateHatchDate, type PurchaseAgeUnit } from '../data-access/purchase-age';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, Segmented, Sheet, StateView, Stepper } from '../../../shared/ui';

@Component({
  selector: 'gg-breeders',
  imports: [FormsModule, RouterLink, Icon, PageHeader, ProductionNav, Segmented, Sheet, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Reproducteurs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
      @if (raceTabs().length > 1) {
        <gg-segmented [options]="raceTabs()" [(value)]="selectedRace" label="Race des reproducteurs" [scrollable]="true" />
      }
      @if (pools.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="mt-3 flex flex-col gap-3">
          @for (p of visiblePools(); track p.id) {
            <a [routerLink]="['/reproducteurs', p.id]" class="card flex items-center gap-3">
              <span class="row-icon text-[14px] font-semibold">{{ breed(p.breedId)?.shortCode ?? '?' }}</span>
              <span class="flex-1">
                <b class="block">{{ breed(p.breedId)?.name ?? '' }}</b>
                <span class="text-[14px]" [class.text-soon]="p.noMale || (p.ratioStatus && p.ratioStatus !== 'OK')" [class.text-good]="!p.noMale && p.ratioStatus === 'OK'" [class.text-text]="!p.noMale && !p.ratioStatus">
                  {{ p.males }} coq{{ p.males !== 1 ? 's' : '' }} · {{ p.females }} poule{{ p.females !== 1 ? 's' : '' }}{{ p.noMale ? ' · sans coq' : ratioLabel(p) ? ' · ' + ratioLabel(p) : '' }}
                </span>
              </span>
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
          @empty { <p class="hint mt-3">Aucun pool de reproducteurs. Ajoutez des animaux pour commencer.</p> }
        </div>
        @if (session.canWrite()) {
          <button class="btn btn-outline mt-4 w-full" (click)="openAdd()"><gg-icon name="plus" [size]="20" />Ajouter des reproducteurs</button>
        }
      }
    </div>
    <gg-sheet [(open)]="adding" title="Ajouter des reproducteurs">
      <label class="label" for="breeder-race">Race</label>
      <select id="breeder-race" class="field" [(ngModel)]="breedId">
        @for (b of breeds.data() ?? []; track b.id) {
          @if (b.active) { <option [value]="b.id">{{ b.name }}</option> }
        }
      </select>
      <label class="label mt-3" for="add-origin-b">Origine</label>
      <select id="add-origin-b" class="field min-w-0" [(ngModel)]="addType">
        <option value="PURCHASE">Achat</option>
        <option value="BORN">Nés ici</option>
      </select>
      <label class="label mt-3" for="add-date-b">{{ addType === 'PURCHASE' ? 'Date d’achat' : 'Date d’éclosion' }}</label>
      <input id="add-date-b" class="field block min-w-0 max-w-full" type="date" [max]="fmt.today()" [(ngModel)]="addDate" />
      @if (addType === 'PURCHASE') {
        <div class="mt-3 flex flex-wrap items-baseline gap-x-2">
          <label class="label !mb-0" for="purchase-age-b">Âge à l’achat</label>
          <span class="hint">Facultatif</span>
        </div>
        <div class="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,7rem)] items-stretch gap-2">
          <input id="purchase-age-b" class="field min-w-0" type="number" inputmode="numeric" min="0" step="1" [(ngModel)]="purchaseAge" />
          <select id="purchase-unit-b" class="field min-w-0" aria-label="Unité de l’âge" [(ngModel)]="purchaseAgeUnit">
            <option value="days">Jours</option>
            <option value="months">Mois</option>
          </select>
        </div>
        @if (estimatedHatchDate() === null) { <p class="hint mt-1">Indiquez un âge entier valide.</p> }
      }
      <div class="card-flush mt-4">
        <div class="row"><span class="row-main row-title">Coqs</span><gg-stepper [(value)]="malesToAdd" label="Coqs" /></div>
        <div class="row"><span class="row-main row-title">Poules</span><gg-stepper [(value)]="femalesToAdd" label="Poules" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!breedId || !addDate || addDate > fmt.today() || (addType === 'PURCHASE' && estimatedHatchDate() === null) || (malesToAdd() + femalesToAdd() < 1) || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? 'Enregistrement...' : 'Ajouter' }}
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
    { success: () => 'Ajoute' },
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
