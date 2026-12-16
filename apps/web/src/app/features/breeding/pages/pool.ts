import { estimateHatchDate, type PurchaseAgeUnit } from '../data-access/purchase-age';
import { diffDays } from '@guettgui/domain';
import { ChangeDetectionStrategy, Component, inject, input, signal, type Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Breed, BreederPool, BreederPoolEventDto } from '@guettgui/contracts';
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
            @if (ratioLabel(p); as lbl) { <dt>Ratio</dt><dd [class.text-good]="p.ratioStatus === 'OK'" [class.text-soon]="p.ratioStatus !== 'OK'">{{ lbl }}</dd> }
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
            <button type="button" class="row !min-h-14 w-full text-left text-[15px]" [disabled]="!session.canWrite()" (click)="openEdit(e)">
              <span class="row-main">
                <span class="block font-medium">{{ eventLabel(e.type) }}{{ e.sex !== 'MIXED' ? ' · ' + (e.sex === 'MALE' ? 'Coqs' : 'Poules') : '' }}{{ e.subGroup ? ' · ' + e.subGroup : '' }}{{ e.reason ? ' · ' + e.reason : '' }}</span>
                <span class="row-sub block">{{ fmt.day(e.date) }} · par {{ e.by.name }}</span>
                @if (e.hatchedOn; as birth) {
                  <span class="row-sub block">{{ e.type === 'PURCHASE' ? 'Âge estimé' : 'Âge' }} · {{ ageLabel(birth) }}</span>
                } @else if (e.type === 'PURCHASE' || e.type === 'BORN') {
                  <span class="row-sub block">Âge non renseigné</span>
                }
              </span>
              <b class="tnum" [class.text-bad]="['DEATH', 'SALE', 'CULLED'].includes(e.type)" [class.text-good]="['PURCHASE', 'BORN'].includes(e.type)">
                {{ ['DEATH', 'SALE', 'CULLED'].includes(e.type) ? '-' : '+' }}{{ e.quantity }}
              </b>
              <gg-icon name="edit" [size]="16" color="var(--color-dash)" class="ml-1 shrink-0" />
            </button>
          }
          @empty { <p class="p-4 text-detail">Aucun evenement</p> }
        </div>
        <gg-audit-meta [meta]="p.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [(open)]="addOpen" title="Ajouter des reproducteurs">
      <label class="label" for="add-origin">Origine</label>
      <select id="add-origin" class="field min-w-0" [(ngModel)]="addType">
        <option value="PURCHASE">Achat</option>
        <option value="BORN">Nés ici</option>
      </select>
      <label class="label mt-3" for="add-date">{{ addType === 'PURCHASE' ? 'Date d’achat' : 'Date d’éclosion' }}</label>
      <input id="add-date" class="field block min-w-0 max-w-full" type="date" [max]="fmt.today()" [(ngModel)]="addDate" />
      @if (addType === 'PURCHASE') {
        <div class="mt-3 flex flex-wrap items-baseline gap-x-2">
          <label class="label !mb-0" for="purchase-age">Âge à l’achat</label>
          <span class="hint">Facultatif</span>
        </div>
        <div class="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,7rem)] items-stretch gap-2">
          <input id="purchase-age" class="field min-w-0" type="number" inputmode="numeric" min="0" step="1" [(ngModel)]="purchaseAge" />
          <select id="purchase-unit" class="field min-w-0" aria-label="Unité de l’âge" [(ngModel)]="purchaseAgeUnit">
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
      <button class="btn btn-primary mt-4" [disabled]="malesToAdd() + femalesToAdd() < 1 || !addDate || addDate > fmt.today() || (addType === 'PURCHASE' && estimatedHatchDate() === null) || addCmd.isPending()" (click)="add()">
        {{ addCmd.isPending() ? 'Enregistrement...' : 'Ajouter' }}
      </button>
    </gg-sheet>

    <gg-sheet [(open)]="exitOpen" title="Enregistrer une sortie">
      <label class="label" for="exit-date">
        Date
        <input id="exit-date" class="field mt-1" type="date" [max]="fmt.today()" [(ngModel)]="exitDate" />
      </label>
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">Nombre</span><gg-stepper [(value)]="exitQty" [min]="1" label="Nombre" /></div>
      </div>
      <select class="field mt-3" [(ngModel)]="exitSex" aria-label="Sexe">
        <option value="MALE">Coqs</option>
        <option value="FEMALE">Poules</option>
        <option value="MIXED">Mixte</option>
      </select>
      <select class="field mt-2" [(ngModel)]="exitType" aria-label="Type de sortie">
        <option value="DEATH">Deces</option>
        <option value="SALE">Vente</option>
        <option value="CULLED">Reforme (vieillesse, faible ponte...)</option>
      </select>
      <input class="field mt-2" [(ngModel)]="exitReason" placeholder="Motif (ex. : vieillesse, maladie, accident)" />
      <button class="btn btn-primary mt-4" [disabled]="!exitDate || exitCmd.isPending()" (click)="exit()">
        {{ exitCmd.isPending() ? 'Enregistrement...' : 'Enregistrer' }}
      </button>
    </gg-sheet>

    <gg-sheet [(open)]="editOpen" [title]="'Corriger : ' + eventLabel(editEvent()?.type ?? '')">
      @if (editEvent(); as e) {
        <p class="hint mb-3">Saisie originale : {{ e.quantity }} · {{ e.sex === 'MALE' ? 'Coqs' : e.sex === 'FEMALE' ? 'Poules' : 'Mixte' }} · {{ fmt.day(e.date) }}{{ e.reason ? ' · ' + e.reason : '' }}</p>
        <label class="label" for="edit-date">Date</label>
        <input id="edit-date" class="field mt-1" type="date" [max]="fmt.today()" [(ngModel)]="editDate" />
        <label class="label mt-3" for="edit-qty">Nombre</label>
        <input id="edit-qty" class="field mt-1" type="number" inputmode="numeric" min="1" max="999999" step="1" [(ngModel)]="editQty" />
        <select class="field mt-2" [(ngModel)]="editSex" aria-label="Sexe">
          <option value="MALE">Coqs</option>
          <option value="FEMALE">Poules</option>
          @if (['DEATH', 'SALE', 'CULLED'].includes(e.type)) {
            <option value="MIXED">Mixte</option>
          }
        </select>
        <input class="field mt-3" [(ngModel)]="editReason" maxlength="500" aria-label="Motif de la correction" placeholder="Motif de la correction (facultatif)" />
        <button class="btn btn-primary mt-4" [disabled]="!canSaveEdit() || editCmd.isPending()" (click)="saveEdit()">
          {{ editCmd.isPending() ? 'Enregistrement...' : 'Corriger' }}
        </button>
      }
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
  protected purchaseAge: number | null = null;
  protected purchaseAgeUnit: PurchaseAgeUnit = 'days';
  protected addDate = this.fmt.today();
  protected readonly exitQty = signal(1);
  protected exitSex: ExitSex = 'FEMALE';
  protected exitType: ExitType = 'DEATH';
  protected exitDate = this.fmt.today();
  protected exitReason = '';
  protected readonly editOpen = signal(false);
  protected readonly editEvent = signal<BreederPoolEventDto | null>(null);
  protected editQty = 1;
  protected editDate = this.fmt.today();
  protected editSex: ExitSex = 'FEMALE';
  protected editReason = '';

  protected readonly addCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/add`, body),
    { success: () => 'Ajoute' },
  );
  protected readonly exitCmd = command(
    (api, body: object) => api.post(`/breeder-pools/${this.id()}/exits`, body),
    { success: () => 'Sortie enregistree' },
  );
  protected readonly editCmd = command(
    (api, body: object) => api.patch(`/breeder-pools/${this.id()}/events/${this.editEvent()?.id}`, body),
    { success: () => 'Evenement corrige' },
  );

  ratioLabel(p: BreederPool): string {
    if (p.ratioStatus === null) return '';
    if (p.ratioStatus === 'TOO_MANY_MALES') return 'Trop de coqs';
    if (p.ratioStatus === 'TOO_FEW_MALES') return 'Peu de coqs';
    return 'Bon';
  }

  breedName(): string {
    const p = this.q.data();
    if (!p) return 'Pool';
    return this.breedsQ.data()?.find((b) => b.id === p.breedId)?.name ?? 'Pool';
  }

  eventLabel(type: string): string {
    const labels: Record<string, string> = { PURCHASE: 'Achat', BORN: 'Nes ici', DEATH: 'Deces', SALE: 'Vente', CULLED: 'Reforme' };
    return labels[type] ?? type;
  }

  openAdd() { this.purchaseAge = null; this.purchaseAgeUnit = 'days'; this.malesToAdd.set(0); this.femalesToAdd.set(0); this.addDate = this.fmt.today(); this.addOpen.set(true); }
  openExit() { this.exitQty.set(1); this.exitDate = this.fmt.today(); this.exitReason = ''; this.exitOpen.set(true); }
  openEdit(e: BreederPoolEventDto) {
    this.editEvent.set(e);
    this.editQty = e.quantity;
    this.editDate = e.date;
    this.editSex = e.sex;
    this.editReason = e.reason ?? '';
    this.editOpen.set(true);
  }

  protected ageLabel(birth: string) {
    const days = diffDays(this.fmt.today(), birth);
    if (days <= 30) return `${days} j`;
    if (days <= 360) return `${Math.floor(days / 30)} mois`;
    const years = Math.floor(days / 360);
    return `${years} ${years === 1 ? 'an' : 'ans'}`;
  }

  protected estimatedHatchDate() {
    return estimateHatchDate(this.addDate, this.purchaseAge, this.purchaseAgeUnit);
  }

  add() {
    if (!this.addDate || this.addDate > this.fmt.today() || (this.addType === 'PURCHASE' && this.estimatedHatchDate() === null)) return;
    this.addCmd.mutate(
      { date: this.addDate, type: this.addType, males: this.malesToAdd(), females: this.femalesToAdd(), hatchedOn: this.addType === 'PURCHASE' ? this.estimatedHatchDate() ?? undefined : undefined },
      { onSuccess: () => this.addOpen.set(false) },
    );
  }

  exit() {
    this.exitCmd.mutate(
      { date: this.exitDate, type: this.exitType, sex: this.exitSex, quantity: this.exitQty(), reason: this.exitReason || null },
      { onSuccess: () => this.exitOpen.set(false) },
    );
  }

  protected canSaveEdit(): boolean {
    return this.session.canWrite() && !!this.editEvent() && Number.isInteger(this.editQty)
      && this.editQty >= 1 && this.editQty <= 999999 && !!this.editDate && this.editDate <= this.fmt.today();
  }

  saveEdit() {
    if (!this.canSaveEdit() || this.editCmd.isPending()) return;
    this.editCmd.mutate(
      { quantity: this.editQty, date: this.editDate, sex: this.editSex, reason: this.editReason || null },
      { onSuccess: () => this.editOpen.set(false) },
    );
  }
}
