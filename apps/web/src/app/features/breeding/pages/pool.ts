import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Breed, BreederPool } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { AuditMeta, Icon, PageHeader, Sheet, StateView, Stepper } from '../../../shared/ui';

type ExitSex = 'MALE' | 'FEMALE' | 'MIXED';
type ExitType = 'DEATH' | 'SALE' | 'CULLED';

@Component({
  selector: 'gg-pool',
  imports: [FormsModule, Icon, PageHeader, Sheet, StateView, Stepper, AuditMeta],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="breedName()" backTo="/reproducteurs" />
    <div class="page">
      @if (q.data(); as p) {
        <div class="card">
          <div class="flex items-baseline justify-between">
            <p><span class="tnum text-[32px] font-semibold">{{ p.total }}</span> <span class="text-text">sujets</span></p>
            <span class="badge">{{ p.status === 'ACTIVE' ? 'Actif' : 'Ferme' }}</span>
          </div>
          <dl class="dl mt-3">
            <dt>Coqs</dt><dd>{{ p.males }}</dd>
            <dt>Poules</dt><dd>{{ p.females }}</dd>
            @if (p.femalesPerMale) { <dt>Ratio</dt><dd>{{ p.femalesPerMale }} poules/coq</dd> }
          </dl>
          @if (p.noMale) { <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />Pas de coq : les oeufs ne seront pas fecondables.</p> }
          @if (session.canWrite()) {
            <div class="mt-4 grid grid-cols-2 gap-2">
              <button type="button" class="choice !items-center !text-center text-[14px]" (click)="openAdd()"><gg-icon name="plus" />Ajouter</button>
              <button type="button" class="choice !items-center !text-center text-[14px]" (click)="openExit()"><gg-icon name="minus" />Sortie</button>
            </div>
          }
        </div>

        <h2 class="section-title">Historique</h2>
        <div class="card-flush">
          @for (e of p.events; track e.id) {
            <div class="row !min-h-14 text-[15px]">
              <span class="row-main">
                <span class="block font-medium">{{ eventLabel(e.type) }}{{ e.sex !== 'MIXED' ? ' · ' + (e.sex === 'MALE' ? 'Coqs' : 'Poules') : '' }}{{ e.subGroup ? ' · ' + e.subGroup : '' }}</span>
                <span class="row-sub block">{{ fmt.day(e.date) }} · par {{ e.by.name }}</span>
              </span>
              <b class="tnum" [class.text-bad]="['DEATH', 'SALE', 'CULLED'].includes(e.type)" [class.text-good]="['PURCHASE', 'BORN'].includes(e.type)">
                {{ ['DEATH', 'SALE', 'CULLED'].includes(e.type) ? '-' : '+' }}{{ e.quantity }}
              </b>
            </div>
          }
          @empty { <p class="p-4 text-detail">Aucun evenement</p> }
        </div>
        <gg-audit-meta [meta]="p.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [(open)]="addOpen" title="Ajouter des reproducteurs">
      <div class="card-flush">
        <div class="row"><span class="row-main row-title">Coqs</span><gg-stepper [(value)]="malesToAdd" label="Coqs" /></div>
        <div class="row"><span class="row-main row-title">Poules</span><gg-stepper [(value)]="femalesToAdd" label="Poules" /></div>
      </div>
      <select class="field mt-3" [(ngModel)]="addType" aria-label="Origine">
        <option value="PURCHASE">Achat</option>
        <option value="BORN">Nes ici</option>
      </select>
      <button class="btn btn-primary mt-4" [disabled]="malesToAdd() + femalesToAdd() < 1 || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? 'Enregistrement...' : 'Ajouter' }}
      </button>
    </gg-sheet>

    <gg-sheet [(open)]="exitOpen" title="Enregistrer une sortie">
      <div class="card-flush">
        <div class="row"><span class="row-main row-title">Nombre</span><gg-stepper [(value)]="exitQty" [min]="1" label="Nombre" /></div>
      </div>
      <select class="field mt-3" [(ngModel)]="exitSex" aria-label="Sexe">
        <option value="MALE">Coqs</option>
        <option value="FEMALE">Poules</option>
        <option value="MIXED">Mixte</option>
      </select>
      <select class="field mt-2" [(ngModel)]="exitType" aria-label="Raison">
        <option value="DEATH">Deces</option>
        <option value="SALE">Vente</option>
        <option value="CULLED">Reforme</option>
      </select>
      <button class="btn btn-primary mt-4" [disabled]="exitCmd.isPending()" (click)="exit()">
        {{ exitCmd.isPending() ? 'Enregistrement...' : 'Enregistrer' }}
      </button>
    </gg-sheet>
  `,
})
export class PoolPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<BreederPool>(() => ['breeder-pool', this.id()], () => `/breeder-pools/${this.id()}`);
  private readonly breedsQ = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly addOpen = signal(false);
  protected readonly exitOpen = signal(false);
  protected readonly malesToAdd = signal(0);
  protected readonly femalesToAdd = signal(0);
  protected addType: 'PURCHASE' | 'BORN' = 'PURCHASE';
  protected readonly exitQty = signal(1);
  protected exitSex: ExitSex = 'FEMALE';
  protected exitType: ExitType = 'DEATH';

  protected readonly addCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/add`, body),
    { success: () => 'Ajoute' },
  );
  protected readonly exitCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/exits`, body),
    { success: () => 'Sortie enregistree' },
  );

  breedName(): string {
    const p = this.q.data();
    if (!p) return 'Pool';
    return this.breedsQ.data()?.find((b) => b.id === p.breedId)?.name ?? 'Pool';
  }

  eventLabel(type: string): string {
    const labels: Record<string, string> = { PURCHASE: 'Achat', BORN: 'Nes ici', DEATH: 'Deces', SALE: 'Vente', CULLED: 'Reforme' };
    return labels[type] ?? type;
  }

  openAdd() { this.malesToAdd.set(0); this.femalesToAdd.set(0); this.addOpen.set(true); }
  openExit() { this.exitQty.set(1); this.exitOpen.set(true); }

  add() {
    this.addCmd.mutate(
      { date: this.fmt.today(), type: this.addType, males: this.malesToAdd(), females: this.femalesToAdd() },
      { onSuccess: () => this.addOpen.set(false) },
    );
  }

  exit() {
    this.exitCmd.mutate(
      { date: this.fmt.today(), type: this.exitType, sex: this.exitSex, quantity: this.exitQty() },
      { onSuccess: () => this.exitOpen.set(false) },
    );
  }
}
