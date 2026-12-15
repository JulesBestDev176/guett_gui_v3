import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

function gcd(a: number, b: number): number { return b === 0 ? a : gcd(b, a % b); }
function ratioText(males: number, females: number): string {
  if (males === 0 || females === 0) return '';
  const g = gcd(males, females);
  const m = males / g;
  const f = females / g;
  return (m === 1 ? '1 coq' : `${m} coqs`) + ' pour ' + (f === 1 ? '1 poule' : `${f} poules`);
}
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, Sheet, StateView, Stepper } from '../../../shared/ui';

@Component({
  selector: 'gg-breeders',
  imports: [FormsModule, RouterLink, Icon, PageHeader, ProductionNav, Sheet, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Reproducteurs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
      @if (pools.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        <div class="mt-3 flex flex-col gap-3">
          @for (p of pools.data(); track p.id) {
            <a [routerLink]="['/reproducteurs', p.id]" class="card flex items-center gap-3">
              <span class="row-icon text-[14px] font-semibold">{{ breed(p.breedId)?.shortCode ?? '?' }}</span>
              <span class="flex-1">
                <b class="block">{{ breed(p.breedId)?.name ?? '' }}</b>
                <span class="text-[14px]" [class.text-soon]="p.noMale" [class.text-text]="!p.noMale">
                  {{ p.males }} coq{{ p.males !== 1 ? 's' : '' }} · {{ p.females }} poule{{ p.females !== 1 ? 's' : '' }}{{ p.noMale ? ' · sans coq' : ratio(p) ? ' · ' + ratio(p) : '' }}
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
      @if (pools.data()?.length) {
        <select class="field" [(ngModel)]="poolId" aria-label="Race">
          @for (p of pools.data(); track p.id) { <option [value]="p.id">{{ breed(p.breedId)?.name ?? p.id }}</option> }
        </select>
      } @else if (breeds.data()?.length) {
        <p class="hint">Aucun pool actif. Le pool sera créé automatiquement lors du premier ajout.</p>
        <select class="field mt-2" [(ngModel)]="poolId" aria-label="Race">
          @for (b of breeds.data(); track b.id) { <option [value]="b.id">{{ b.name }}</option> }
        </select>
      }
      <div class="card-flush mt-4">
        <div class="row"><span class="row-main row-title">Coqs</span><gg-stepper [(value)]="malesToAdd" label="Coqs" /></div>
        <div class="row"><span class="row-main row-title">Poules</span><gg-stepper [(value)]="femalesToAdd" label="Poules" /></div>
      </div>
      <select class="field mt-3" [(ngModel)]="addType" aria-label="Origine">
        <option value="PURCHASE">Achat</option>
        <option value="BORN">Nes ici (naissance)</option>
      </select>
      <label class="label mt-3" for="add-date-b">
        {{ addType === 'PURCHASE' ? "Date d'achat" : 'Date de naissance / eclosion' }}
        <input id="add-date-b" class="field mt-1" type="date" [max]="fmt.today()" [(ngModel)]="addDate" />
      </label>
      <button class="btn btn-primary mt-4" [disabled]="!poolId || !addDate || (malesToAdd() + femalesToAdd() < 1) || addCmd.isPending()" (click)="add()">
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
  protected readonly adding = signal(false);
  protected poolId = '';
  protected addType: 'PURCHASE' | 'BORN' = 'PURCHASE';
  protected addDate = this.fmt.today();
  protected readonly malesToAdd = signal(0);
  protected readonly femalesToAdd = signal(0);
  protected readonly addCmd = command(
    (api, body: { date: string; type: 'PURCHASE' | 'BORN'; males: number; females: number }) => api.post(`/breeder-pools/${this.poolId}/add`, body),
    { success: () => 'Ajoute' },
  );

  ratio(p: BreederPool): string { return ratioText(p.males, p.females); }

  breed(id: string): Breed | undefined {
    return this.breeds.data()?.find((b) => b.id === id);
  }

  openAdd() {
    this.poolId = this.pools.data()?.[0]?.id ?? this.breeds.data()?.[0]?.id ?? '';
    this.malesToAdd.set(0);
    this.femalesToAdd.set(0);
    this.addDate = this.fmt.today();
    this.adding.set(true);
  }

  add() {
    this.addCmd.mutate(
      { date: this.addDate, type: this.addType, males: this.malesToAdd(), females: this.femalesToAdd() },
      { onSuccess: () => { this.adding.set(false); } },
    );
  }
}
