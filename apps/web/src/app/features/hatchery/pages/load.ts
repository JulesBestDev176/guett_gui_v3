import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { IncubationBatch, Incubator, LoadProposal } from '@guettgui/contracts';
import { addDays, diffDays, type LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Toasts } from '../../../core/ui/toast';
import { Art, DateField, Icon, PageHeader, Segmented, StateView, Stepper, type Option } from '../../../shared/ui';
import { breedsQuery } from '../data-access/hatchery';
import { tr } from '../../../core/i18n/i18n';

/** Maquette « Charger » : race, œufs proposés du plus ancien au plus récent, places, dates prévues. */
@Component({
  selector: 'gg-load',
  imports: [Art, DateField, Icon, PageHeader, Segmented, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.load.title', { name: (inc.data()?.name ?? '') })" />
    <div class="page !pb-40">
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" [label]="tr('common.breed')" />

      <h2 class="section-title">{{ tr('pages.load.offered') }} <small>{{ tr('common.oldestFirst') }}</small></h2>
      @if (proposal.isPending()) { <gg-state kind="loading" /> }
      @else if (proposal.data(); as p) {
        @if (!p.rows.length && !p.tooOld.length) {
          <gg-state [title]="tr('pages.load.noEggs')" [message]="tr('pages.load.noEggsHint')" icon="egg" />
        } @else {
          <div class="card-flush">
            @for (r of p.rows; track r.collectionId) {
              <div class="row">
                <span class="tile"><gg-art name="egg" [size]="26" /></span>
                <span class="row-main">
                  <span class="row-title block">{{ fmt.day(r.date) }}</span>
                  <span class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1"><span class="row-sub">{{ tr('pages.load.eggsCount', { available: r.available }) }}</span><span class="badge" [class.badge-bad]="r.freshness === 'EXPIRED'" [class.badge-soon]="r.freshness === 'SOON'" [class.badge-good]="r.freshness === 'FRESH'">{{ freshness(r.ageDays) }}</span></span>
                </span>
                <gg-stepper [value]="qty()[r.collectionId] ?? 0" (valueChange)="setQty(r.collectionId, $event)" [max]="maxFor(r.collectionId, r.available)" [label]="tr('pages.load.eggsOf', { date: fmt.day(r.date) })" />
              </div>
            }
            @for (o of p.tooOld; track o.date) {
              <div class="row opacity-50" aria-disabled="true">
                <span class="row-main"><span class="row-title block">{{ tr('pages.load.dayEggs', { date: fmt.day(o.date), available: o.available }) }}</span><span class="row-sub block">{{ tr('pages.load.tooOld') }}</span></span>
                <gg-icon name="lock" [size]="20" />
              </div>
            }
          </div>
        }

        <div class="card mt-3">
          <div class="flex items-baseline justify-between"><span class="text-[15px] text-text">{{ tr('pages.load.places') }}</span><span class="tnum"><b class="text-[20px]">{{ total() }}</b><span class="ms-1 text-text">{{ tr('pages.load.freeOf', { free: p.free }) }}</span></span></div>
          <div class="gauge mt-2"><span [style.width.%]="p.free ? (min(total(), p.free) / p.free) * 100 : 0" [style.background]="over() ? 'var(--color-bad)' : null"></span></div>
        </div>
        <gg-date-field class="mt-3" [label]="tr('pages.load.date')" [(value)]="date" [min]="minDate()" [max]="fmt.today()" />
        <dl class="facts">
          <div><dt>{{ tr('common.candling') }}</dt><dd>{{ fmt.day(planned(p.calendarIfToday.candlingOn), { relative: false }) }}</dd></div>
          <div><dt>{{ tr('common.hatching') }}</dt><dd>{{ fmt.day(planned(p.calendarIfToday.hatchStartOn), { relative: false }) }}</dd></div>
        </dl>
        @if (over()) {
          <p class="alert alert-bad mt-3" role="alert"><gg-icon name="warning" [size]="20" />{{ tr('pages.load.overflow', { free: total() - p.free }) }}</p>
          @if (session.isAdmin()) {
            <label class="label mt-3" for="why">{{ tr('pages.load.force') }}</label>
            <input id="why" class="field" [value]="override()" (input)="override.set($any($event.target).value)" [placeholder]="tr('pages.load.forceExample')" />
          }
        }
      }
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!total() || date() < (minDate() ?? '') || (over() && !override().trim()) || save.isPending()" (click)="submit()">{{ tr('pages.load.submit', { count: total() }) }}</button>
    </div>
  `,
})
export class LoadPage {
  protected readonly tr = tr;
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
  protected readonly date = signal<LocalDate>(this.fmt.today());
  /** On ne charge pas un œuf avant le jour où il a été ramassé. */
  protected readonly minDate = computed(() => (this.proposal.data()?.rows ?? []).reduce<LocalDate | null>((last, r) => ((this.qty()[r.collectionId] ?? 0) > 0 && (!last || r.date > last) ? r.date : last), null));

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

  /** Le serveur calcule le calendrier pour aujourd'hui ; un chargement déjà fait décale tout d'autant. */
  planned(date: LocalDate): LocalDate {
    return addDays(date, diffDays(this.date(), this.fmt.today()));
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
    if (left <= 0) return tr('pages.load.lastDay');
    if (left === 1) return tr('pages.load.expiresTomorrow');
    return age <= 2 ? tr('pages.load.fresh') : tr('common.good');
  }

  submit() {
    const sources = Object.entries(this.qty()).filter(([, q]) => q > 0).map(([collectionId, quantity]) => ({ collectionId, quantity }));
    const n = this.total();
    this.save.mutate(
      { date: this.date(), breedId: this.breedId(), sources, overrideReason: this.over() ? this.override().trim() : undefined },
      {
        onSuccess: (b) => {
          this.toasts.show(tr('pages.load.done', { n, n2: b.number }), 'ok', { label: tr('common.see'), run: () => void this.router.navigate(['/chargements', b.id]) });
          void this.router.navigate(['/chargements', b.id], { replaceUrl: true });
        },
      },
    );
  }
}
