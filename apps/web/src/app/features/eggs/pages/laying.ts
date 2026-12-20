import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Breed, BreederPool, EggCollection, LayingDay } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { ApiError } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, Segmented, StateView, Stepper } from '../../../shared/ui';

@Component({
  selector: 'gg-laying',
  imports: [Icon, PageHeader, RouterLink, Segmented, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Saisir la ponte" backTo="/oeufs" />
    <div class="page !pb-40">
      <gg-segmented [options]="dates()" [value]="dateTab()" (valueChange)="chooseDate($event)" label="Date de la ponte" />
      @if (customDate()) {
        <label class="sr-only" for="collection-date">Choisir une date</label>
        <input id="collection-date" class="field mt-2 !min-h-11" type="date" [value]="date()" [max]="maxDate()" (change)="setDate($event)" />
      }

      <h2 class="section-title">Groupe de reproductrices</h2>
      @if (pools.isPending()) {
        <gg-state kind="loading" />
      } @else if (pools.isError()) {
        <gg-state kind="error" message="Impossible de charger les groupes">
          <button retry class="btn btn-outline" (click)="pools.refetch()">Réessayer</button>
        </gg-state>
      } @else if (!pools.data()?.length) {
        <gg-state title="Aucun groupe" message="Créez un groupe de reproductrices pour saisir la ponte." icon="hen">
          <a class="btn btn-outline" routerLink="/reproducteurs">Voir les reproductrices</a>
        </gg-state>
      } @else {
        <gg-segmented [options]="poolOptions()" [value]="poolId()" (valueChange)="pick($event)" label="Groupe de reproductrices" [scrollable]="true" />
        @if (selected(); as p) {
          <p class="hint mt-2">{{ p.females }} poule{{ p.females === 1 ? '' : 's' }} · {{ p.males }} coq{{ p.males === 1 ? '' : 's' }}</p>
        }
      }

      @if (poolId()) {
        @if (selected()?.noMale) {
          <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />Pas de coq dans ce groupe : ces œufs sont non fertiles (vente ou maison).</p>
        }
        @if (doneFor(poolId() ?? ''); as c) {
          <p class="alert alert-soon mt-3"><gg-icon name="edit" [size]="20" />Déjà saisi ({{ c.collected }} œufs). Vous allez corriger ce chiffre.</p>
        }

        <div class="card mt-3 py-6">
          <p class="mb-1 text-center text-[15px] text-text">Œufs ramassés</p>
          @if (historyBase(); as base) {
            <p class="mb-4 text-center text-[13px] text-detail">Moyenne 7 j : {{ base }} œufs</p>
          } @else {
            <p class="mb-4 text-center text-[13px] text-detail">&nbsp;</p>
          }
          <gg-stepper size="lg" [(value)]="collected" label="Œufs ramassés" [max]="10000" />
          <div class="mt-5 flex justify-center gap-2">
            @for (n of quick(); track n) {
              <button type="button" class="chip !min-w-12 !px-0 tnum" [attr.aria-pressed]="collected() === n" (click)="collected.set(n)">{{ n }}</button>
            }
          </div>
        </div>

        <div class="card mt-3 flex items-center justify-between">
          <div><p class="font-medium">Abîmés</p><p class="hint">Cassés, fêlés, sales</p></div>
          <gg-stepper [(value)]="damaged" label="Œufs abîmés" [max]="collected()" />
        </div>

        <label class="mt-3 block text-[14px] font-medium" for="laying-notes">
          Notes <span class="font-normal text-detail">(optionnel)</span>
          <textarea id="laying-notes" class="field mt-1 resize-none" rows="2" [value]="notes()" (input)="notes.set($any($event.target).value)" placeholder="Ex. : éclaircissement du feuillage, orage..."></textarea>
        </label>
      }
    </div>

    @if (poolId()) {
      <div class="bottom-bar">
        <button class="btn btn-primary" [disabled]="!poolId() || waitingForDay() || saving()" (click)="save()">
          {{ saving() ? 'Enregistrement...' : 'Enregistrer ' + collected() + ' œuf' + (collected() !== 1 ? 's' : '') + ' · ' + selectedBreedName() }}
        </button>
      </div>
    }
  `,
})
export class LayingPage {
  private readonly fmt = inject(Format);
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  private readonly qc = inject(QueryClient);

  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly maxDate = computed(() => this.fmt.today());
  protected readonly poolId = signal<string | null>(null);
  protected readonly collected = signal(0);
  protected readonly damaged = signal(0);
  protected readonly notes = signal('');
  protected readonly saving = signal(false);
  private loadedSelection = "";

  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly done = query<EggCollection[]>(() => ['egg-collections', this.date()], () => '/egg-collections', () => ({ date: this.date() }));
  protected readonly waitingForDay = computed(() => this.outbox.online() && this.done.isPending());
  protected readonly history = query<LayingDay[]>(() => ['eggs-laying-7'], () => '/eggs/laying', () => ({ days: 7 }));

  protected readonly selected = computed(() => this.pools.data()?.find((p) => p.id === this.poolId()) ?? null);
  protected readonly selectedBreedName = computed(() => {
    const p = this.selected();
    return p ? this.breedName(p.breedId) : '';
  });

  /** Moyenne des 7 derniers jours pour la race du pool sélectionné (jours avec ponte seulement). */
  protected readonly historyBase = computed((): number | null => {
    const p = this.selected();
    if (!p || !this.history.data()) return null;
    const days = this.history.data()!.filter((d) => d.breedId === p.breedId && d.collected > 0);
    if (!days.length) return null;
    return Math.round(days.reduce((a, d) => a + d.collected, 0) / days.length);
  });

  /** Raccourcis centrés sur la moyenne historique, ou sur 80 % des femelles faute d'historique. */
  protected readonly quick = computed(() => {
    const p = this.selected();
    if (!p) return [];
    const base = this.historyBase() ?? Math.round(p.females * 0.8);
    return [base - 2, base - 1, base, base + 1, base + 2].filter((n) => n >= 0);
  });

  constructor() {
    effect(() => {
      const ps = this.pools.data();
      if (ps && !this.poolId()) {
        const next = ps.find((p) => !this.doneFor(p.id)) ?? ps[0];
        if (next) this.pick(next.id);
      }
    });
    effect(() => {
      const group = this.poolId();
      const collections = this.done.data();
      if (!group || !collections) return;
      const key = `${this.date()}:${group}`;
      if (key === this.loadedSelection) return;
      this.loadedSelection = key;
      const row = collections.find((entry) => entry.poolId === group);
      this.collected.set(row?.collected ?? 0);
      this.damaged.set(row?.damaged ?? 0);
    });
  }

  protected readonly customDate = signal(false);
  protected readonly dateTab = computed(() => this.customDate() ? 'other' : this.date());
  protected readonly dates = computed(() => [
    { value: this.maxDate(), label: 'Aujourd’hui' },
    { value: addDays(this.maxDate(), -1), label: 'Hier' },
    { value: 'other', label: 'Autre date' },
  ]);
  protected readonly poolOptions = computed(() => (this.pools.data() ?? []).map((p) => {
    const name = this.breedName(p.breedId) || 'Groupe';
    return { value: p.id, label: this.doneFor(p.id) ? name + ' ✓' : name };
  }));

  protected chooseDate(value: string | null) {
    if (!value) return;
    this.customDate.set(value === 'other');
    if (value !== 'other') this.changeDate(value);
  }

  setDate(event: Event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.value && target.value <= this.maxDate()) this.changeDate(target.value);
  }

  private changeDate(date: LocalDate) {
    if (date === this.date()) return;
    this.date.set(date);
    this.collected.set(0);
    this.damaged.set(0);
    this.notes.set('');
  }

  doneFor(poolId: string) {
    return this.done.data()?.find((c) => c.poolId === poolId) ?? null;
  }

  breedName(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }

  pick(id: string | null) {
    if (!id) return;
    this.poolId.set(id);
    const existing = this.doneFor(id);
    this.collected.set(existing?.collected ?? 0);
    this.damaged.set(existing?.damaged ?? 0);
    this.notes.set('');
  }

  async save() {
    const p = this.selected();
    if (!p || this.waitingForDay()) return;
    const label = this.breedName(p.breedId);
    this.saving.set(true);
    try {
      const body: Record<string, unknown> = { date: this.date(), poolId: p.id, collected: this.collected(), damaged: this.damaged() };
      if (this.notes().trim()) body['notes'] = this.notes().trim();
      const r = await this.outbox.send('/egg-collections', body, `Ponte ${label} : ${this.collected()} œufs`);
      void this.qc.invalidateQueries();
      this.toasts.show(
        r.queued ? `${label} gardé sur le téléphone, envoi au retour du réseau` : `${this.collected()} œufs enregistrés · ${label}`,
        r.queued ? 'info' : 'ok',
      );
      const remaining = (this.pools.data() ?? []).filter((x) => x.id !== p.id && !this.doneFor(x.id));
      if (remaining[0]) this.pick(remaining[0].id);
      else void this.router.navigateByUrl('/oeufs');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.saving.set(false);
    }
  }
}
