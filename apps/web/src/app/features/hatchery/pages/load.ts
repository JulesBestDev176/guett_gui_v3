import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { IncubationBatch, Incubator, LoadProposal } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, Segmented, StateView, Stepper, type Option } from '../../../shared/ui';
import { breedsQuery } from '../data-access/hatchery';

/** Maquette « Charger » : race, œufs proposés du plus ancien au plus récent, places, dates prévues. */
@Component({
  selector: 'gg-load',
  imports: [Icon, PageHeader, Segmented, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Charger · ' + (inc.data()?.name ?? '')" />
    <div class="page !pb-40">
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />

      <h2 class="section-title">Œufs proposés <small>les plus anciens d’abord</small></h2>
      @if (proposal.isPending()) { <gg-state kind="loading" /> }
      @else if (proposal.data(); as p) {
        @if (!p.rows.length && !p.tooOld.length) {
          <gg-state title="Pas d’œufs à couver pour cette race" message="Seuls les œufs fécondés et assez frais sont proposés." icon="egg" />
        } @else {
          <div class="card-flush">
            @for (r of p.rows; track r.collectionId) {
              <div class="row">
                <span class="row-main">
                  <span class="row-title block">{{ fmt.day(r.date) }} · {{ r.available }} œufs</span>
                  <span class="mt-1 inline-flex"><span class="badge" [class.badge-bad]="r.freshness === 'EXPIRED'" [class.badge-soon]="r.freshness === 'SOON'" [class.badge-good]="r.freshness === 'FRESH'">{{ freshness(r.ageDays) }}</span></span>
                </span>
                <gg-stepper [value]="qty()[r.collectionId] ?? 0" (valueChange)="setQty(r.collectionId, $event)" [max]="maxFor(r.collectionId, r.available)" [label]="'Œufs du ' + fmt.day(r.date)" />
              </div>
            }
            @for (o of p.tooOld; track o.date) {
              <div class="row opacity-50" aria-disabled="true">
                <span class="row-main"><span class="row-title block">{{ fmt.day(o.date) }} · {{ o.available }} œufs</span><span class="row-sub block">Trop vieux pour couver : à vendre ou manger</span></span>
                <gg-icon name="lock" [size]="20" />
              </div>
            }
          </div>
        }

        <div class="card mt-3">
          <div class="flex items-baseline justify-between"><span class="text-[15px] text-text">Places</span><span class="tnum"><b class="text-[20px]">{{ total() }}</b> <span class="text-text">/ {{ p.free }} libres</span></span></div>
          <div class="gauge mt-2"><span [style.width.%]="p.free ? (min(total(), p.free) / p.free) * 100 : 0" [style.background]="over() ? 'var(--color-bad)' : null"></span></div>
          <dl class="dl mt-4">
            <dt class="flex items-center gap-2"><gg-icon name="candle" [size]="18" />Mirage</dt><dd>{{ fmt.day(p.calendarIfToday.candlingOn, { relative: false }) }}</dd>
            <dt class="flex items-center gap-2"><gg-icon name="eggCracked" [size]="18" />Éclosion</dt><dd>{{ fmt.day(p.calendarIfToday.hatchStartOn, { relative: false }) }}</dd>
          </dl>
        </div>
        @if (over()) {
          <p class="alert alert-bad mt-3" role="alert"><gg-icon name="warning" [size]="20" />{{ total() - p.free }} œufs de trop pour la place libre.</p>
          @if (session.isAdmin()) {
            <label class="label mt-3" for="why">Forcer quand même (motif obligatoire)</label>
            <input id="why" class="field" [value]="override()" (input)="override.set($any($event.target).value)" placeholder="Ex. : plateau supplémentaire ajouté" />
          }
        }
      }
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!total() || (over() && !override().trim()) || save.isPending()" (click)="submit()">Charger {{ total() }} œufs</button>
    </div>
  `,
})
export class LoadPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  readonly id = input.required<string>();
  protected readonly breeds = breedsQuery();
  protected readonly breedId = signal<string | null>(null);
  protected readonly qty = signal<Record<string, number>>({});
  protected readonly override = signal('');
  protected readonly inc = query<Incubator>(() => ['incubator', this.id()], () => `/incubators/${this.id()}`);
  protected readonly proposal = query<LoadProposal>(() => ['load-proposal', this.id(), this.breedId()], () => (this.breedId() ? `/incubators/${this.id()}/load-proposal` : null), () => ({ breedId: this.breedId() }));
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).filter((b) => b.active).map((b) => ({ value: b.id, label: b.name })));
  protected readonly total = computed(() => Object.values(this.qty()).reduce((a, b) => a + b, 0));
  protected readonly over = computed(() => this.total() > (this.proposal.data()?.free ?? 0));
  protected readonly min = Math.min;

  protected readonly save = command((api, body: unknown) => api.post<IncubationBatch>(`/incubators/${this.id()}/batches`, body));

  constructor() {
    effect(() => {
      const b = this.breeds.data();
      if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id);
    });
    // Pré-remplit avec la proposition FIFO du serveur.
    effect(() => {
      const p = this.proposal.data();
      if (p) this.qty.set(Object.fromEntries(p.rows.map((r) => [r.collectionId, r.proposed])));
    });
  }

  setQty(id: string, v: number) {
    this.qty.update((q) => ({ ...q, [id]: v }));
  }

  /** Plafond par ligne : min(œufs disponibles, places libres restantes + ce qui est déjà sélectionné sur cette ligne). */
  maxFor(id: string, available: number): number {
    const free = this.proposal.data()?.free ?? 0;
    const current = this.qty()[id] ?? 0;
    const othersTotal = this.total() - current;
    return Math.min(available, Math.max(0, free - othersTotal));
  }

  freshness(age: number): string {
    const max = this.session.farm()?.settings.hatchingMaxAgeDays ?? 7;
    const left = max - age;
    if (left <= 0) return 'Dernier jour';
    if (left === 1) return 'Périme demain';
    return age <= 2 ? 'Frais' : 'Bon';
  }

  submit() {
    const sources = Object.entries(this.qty()).filter(([, q]) => q > 0).map(([collectionId, quantity]) => ({ collectionId, quantity }));
    const n = this.total();
    this.save.mutate(
      { date: this.fmt.today(), breedId: this.breedId(), sources, overrideReason: this.over() ? this.override().trim() : undefined },
      {
        onSuccess: (b) => {
          this.toasts.show(`${n} œufs chargés · n° ${b.number}`, 'ok', { label: 'Voir', run: () => void this.router.navigate(['/chargements', b.id]) });
          void this.router.navigate(['/chargements', b.id], { replaceUrl: true });
        },
      },
    );
  }
}
