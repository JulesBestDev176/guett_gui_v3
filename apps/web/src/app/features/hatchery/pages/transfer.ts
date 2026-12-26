import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Housing, IncubationBatch, RearingLot } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { DateField, Icon, PageHeader, Segmented, StateView, Stepper } from '../../../shared/ui';
import { breedsQuery } from '../data-access/hatchery';

/** Maquette « Sortie » : nombre de poussins, nouveau lot ou lot existant, poussinière, vaccin. */
@Component({
  selector: 'gg-transfer',
  imports: [DateField, Icon, PageHeader, Segmented, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Sortir les poussins" />
    <div class="page !pb-40">
      @if (batches.data(); as list) {
        @if (!ready().length) { <gg-state title="Aucun poussin à sortir" message="Notez d’abord les éclosions d’un chargement." icon="chick" /> }
        @else {
          @if (ready().length > 1) {
            <span class="label">Chargement</span>
            <div class="flex flex-col gap-2">
              @for (b of ready(); track b.id) {
                <button type="button" role="radio" class="choice" [attr.aria-checked]="batchId() === b.id" (click)="batchId.set(b.id)">
                  <b>N° {{ b.number }}, {{ breed(b.breedId) }}</b><span class="hint">{{ b.readyToTransfer }} poussins prêts, {{ b.incubatorName }}</span>
                </button>
              }
            </div>
          }
          <div class="mt-6">
            <gg-stepper size="lg" [(value)]="qty" [max]="current()?.readyToTransfer ?? 0" label="Poussins sortis" />
          </div>

          <h2 class="section-title">Lot</h2>
          <gg-segmented [options]="[{ value: 'NEW', label: 'Nouveau ' + nextCode() }, { value: 'EXISTING', label: 'Existant', disabled: !sameAge().length }]" [(value)]="target" label="Lot" />

          @if (target() === 'NEW') {
            <h2 class="section-title">Où vont-ils ?</h2>
            <div class="grid grid-cols-2 gap-3">
              @for (h of brooders(); track h.id) {
                <button type="button" role="radio" class="choice" [attr.aria-checked]="housingId() === h.id" [disabled]="h.free < qty()" (click)="housingId.set(h.id)">
                  <b>{{ h.name }}</b><span class="hint">{{ h.free }} places libres</span>
                </button>
              }
            </div>
          } @else {
            <div class="mt-3 flex flex-col gap-2">
              @for (l of sameAge(); track l.id) {
                <button type="button" role="radio" class="choice" [attr.aria-checked]="lotId() === l.id" (click)="lotId.set(l.id)"><b>{{ l.code }}</b><span class="hint">{{ l.current }} sujets · {{ l.housingName }}</span></button>
              }
            </div>
          }

          <gg-date-field class="mt-3" label="Date de la sortie" [(value)]="date" [min]="hatchedOn()" [max]="fmt.today()" />
          <label class="card mt-3 flex min-h-14 items-center gap-3">
            <input type="checkbox" class="size-6 accent-action" [checked]="vaccinate()" (change)="vaccinate.set($any($event.target).checked)" />
            <span class="tile"><gg-icon name="syringe" [size]="21" /></span><span class="flex-1 font-medium">Vaccin fait à la sortie</span>
          </label>
          @if (vaccinate()) {
            <label class="label mt-3" for="vac">Vaccin</label>
            <input id="vac" class="field" [value]="vaccineName()" (input)="vaccineName.set($any($event.target).value)" placeholder="Nom du vaccin" />
          }
        }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!qty() || !valid() || (vaccinate() && !vaccineName().trim()) || save.isPending()" (click)="submit()">Sortir {{ qty() }} poussin{{ qty() > 1 ? 's' : '' }}</button></div>
  `,
})
export class TransferPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  readonly batch = input<string>('');
  protected readonly batches = query<IncubationBatch[]>(() => ['batches', 'open'], () => '/batches', () => ({ open: true }));
  protected readonly housings = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  private readonly breeds = breedsQuery();
  protected readonly batchId = signal<string | null>(null);
  protected readonly qty = signal(0);
  protected readonly target = signal<'NEW' | 'EXISTING' | null>('NEW');
  protected readonly housingId = signal<string | null>(null);
  protected readonly lotId = signal<string | null>(null);
  private readonly session = inject(Session);
  protected readonly vaccinate = signal(true);
  /** Premier vaccin du plan de l'élevage (âge le plus bas), modifiable. */
  protected readonly vaccineName = signal(this.session.farm()?.settings.vaccinationPlan?.slice().sort((a, b) => a.ageDays - b.ageDays)[0]?.vaccine ?? '');

  protected readonly ready = computed(() => (this.batches.data() ?? []).filter((b) => b.readyToTransfer > 0));
  protected readonly current = computed(() => this.ready().find((b) => b.id === this.batchId()) ?? null);
  protected readonly brooders = computed(() => (this.housings.data() ?? []).filter((h) => h.kind === 'BROODER' || h.kind === 'GROWER'));
  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly hatchedOn = computed(() => this.current()?.hatches.map((h) => h.date).sort()[0] ?? null);
  protected readonly sameAge = computed(() => {
    const b = this.current();
    if (!b) return [];
    const hatched = b.hatches[0]?.date ?? this.fmt.today();
    return (this.lots.data() ?? []).filter((l) => l.breedId === b.breedId && Math.abs(Date.parse(l.hatchedOn) - Date.parse(hatched)) <= 3 * 86400000);
  });
  protected readonly nextCode = computed(() => {
    const b = this.current();
    const code = this.breeds.data()?.find((x) => x.id === b?.breedId)?.shortCode ?? '';
    return code ? `P-${code}` : '';
  });
  protected readonly valid = computed(() => (this.target() === 'NEW' ? !!this.housingId() : !!this.lotId()));
  protected readonly save = command((api, body: unknown) => api.post<RearingLot>('/transfers', body), { success: (l) => `${this.qty()} poussins dans ${l.code}` });

  constructor() {
    effect(() => {
      const r = this.ready();
      if (r.length && !this.batchId()) this.batchId.set(r.find((b) => b.id === this.batch())?.id ?? r[0]!.id);
    });
    effect(() => {
      const b = this.current();
      if (b) this.qty.set(b.readyToTransfer);
    });
    effect(() => {
      const free = this.brooders().find((h) => h.free >= this.qty());
      if (free && !this.housingId()) this.housingId.set(free.id);
    });
  }

  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }

  submit() {
    const target = this.target() === 'NEW' ? { kind: 'NEW', housingId: this.housingId() } : { kind: 'EXISTING', lotId: this.lotId() };
    this.save.mutate(
      { date: this.date(), sources: [{ batchId: this.batchId(), quantity: this.qty() }], target, vaccinate: this.vaccinate(), vaccineName: this.vaccinate() ? this.vaccineName().trim() : undefined },
      { onSuccess: (l) => void this.router.navigate(['/lots', l.id], { replaceUrl: true }) },
    );
  }
}
