import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Breed, BreederPool, EggCollection, LayingDay } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { ApiError } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { DateField, Icon, PageHeader, Segmented, StateView, Stepper } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-laying',
  imports: [DateField, Icon, PageHeader, RouterLink, Segmented, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.laying.title')" backTo="/oeufs" />
    <div class="page !pb-40">
      <span class="label">{{ tr('pages.laying.group') }}</span>
      @if (pools.isPending()) {
        <gg-state kind="loading" />
      } @else if (pools.isError()) {
        <gg-state kind="error" [message]="tr('pages.laying.groupsError')">
          <button retry class="btn btn-outline" (click)="pools.refetch()">{{ tr('common.retry') }}</button>
        </gg-state>
      } @else if (!pools.data()?.length) {
        <gg-state [title]="tr('pages.laying.noGroup')" [message]="tr('pages.laying.noGroupHint')" icon="hen">
          <a class="btn btn-outline" routerLink="/reproducteurs">{{ tr('pages.laying.seeBreeders') }}</a>
        </gg-state>
      } @else {
        <gg-segmented [options]="poolOptions()" [value]="poolId()" (valueChange)="pick($event)" [label]="tr('pages.laying.groupsLabel')" [scrollable]="true" />
        @if (selected(); as p) {
          <p class="hint mt-2">{{ tr('count.hen', { count: p.females }) }} · {{ tr('count.rooster', { count: p.males }) }}</p>
        }
      }

      @if (poolId()) {
        @if (selected()?.noMale) {
          <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />{{ tr('pages.laying.noRooster') }}</p>
        }
        @if (doneFor(poolId() ?? ''); as c) {
          <p class="alert alert-soon mt-3"><gg-icon name="edit" [size]="20" />{{ tr('pages.laying.already', { collected: c.collected }) }}</p>
        }

        <gg-date-field class="mt-3" [label]="tr('pages.laying.date')" [value]="date()" (valueChange)="changeDate($event)" [max]="fmt.today()" />

        <div class="mt-5">
          <gg-stepper size="lg" [(value)]="collected" [label]="tr('common.collectedEggs')" [max]="10000" />
          <div class="mt-5 flex justify-center gap-2">
            @for (n of quick(); track n) {
              <button type="button" class="chip !min-w-12 !px-0 tnum" [attr.aria-pressed]="collected() === n" (click)="collected.set(n)">{{ n }}</button>
            }
          </div>
          @if (historyBase(); as base) { <p class="hint mt-3 text-center">{{ tr('pages.laying.weekAverage', { base }) }}</p> }
        </div>

        <div class="card mt-5 flex items-center justify-between">
          <div><p class="font-semibold">{{ tr('common.damaged') }}</p><p class="hint">{{ tr('pages.laying.damagedHint') }}</p></div>
          <gg-stepper [(value)]="damaged" [label]="tr('pages.laying.damagedEggs')" [max]="collected()" />
        </div>

        <label class="mt-3 block text-[14px] font-medium" for="laying-notes">
          {{ tr('pages.laying.notes') }} <span class="font-normal text-detail">{{ tr('pages.laying.optional') }}</span>
          <textarea id="laying-notes" class="field mt-1 resize-none" rows="2" [value]="notes()" (input)="notes.set($any($event.target).value)" [placeholder]="tr('pages.laying.notesExample')"></textarea>
        </label>
      }
    </div>

    @if (poolId()) {
      <div class="bottom-bar">
        <button class="btn btn-primary" [disabled]="!poolId() || waitingForDay() || saving()" (click)="save()">
          {{ saving() ? tr('common.saving') : tr('pages.laying.submit', { count: collected(), selectedBreedName: selectedBreedName() }) }}
        </button>
      </div>
    }
  `,
})
export class LayingPage {
  protected readonly tr = tr;
  /** Nombre d'œufs déjà dit à l'assistant (`?oeufs=24`), proposé à la place de zéro. */
  readonly oeufs = input<string>();
  /** Groupe d'où l'on vient (`?groupe=…`). */
  readonly groupe = input<string>();

  protected readonly fmt = inject(Format);
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  private readonly qc = inject(QueryClient);

  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly poolId = signal<string | null>(null);
  protected readonly collected = signal(0);
  protected readonly damaged = signal(0);
  protected readonly notes = signal('');
  protected readonly saving = signal(false);
  private loadedSelection = '';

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
        const next = ps.find((p) => p.id === this.groupe()) ?? ps.find((p) => !this.doneFor(p.id)) ?? ps[0];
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
      this.collected.set(row?.collected ?? this.asked());
      this.damaged.set(row?.damaged ?? 0);
    });
  }

  protected readonly poolOptions = computed(() => (this.pools.data() ?? []).map((p) => {
    const name = this.breedName(p.breedId) || tr('pages.laying.group');
    return { value: p.id, label: this.doneFor(p.id) ? name + ' ✓' : name };
  }));

  protected changeDate(date: LocalDate | null) {
    if (!date || date === this.date()) return;
    this.date.set(date);
    this.collected.set(0);
    this.damaged.set(0);
    this.notes.set('');
  }

  private asked(): number {
    const n = Math.trunc(Number(this.oeufs() ?? 0));
    return n > 0 && n <= 10_000 ? n : 0;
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
    this.collected.set(existing?.collected ?? this.asked());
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
      const r = await this.outbox.send('/egg-collections', body, tr('pages.laying.write', { label, collected: this.collected() }));
      void this.qc.invalidateQueries();
      this.toasts.show(
        r.queued ? tr('pages.laying.queued', { label }) : tr('pages.laying.done', { collected: this.collected(), label }),
        r.queued ? 'info' : 'ok',
      );
      const remaining = (this.pools.data() ?? []).filter((x) => x.id !== p.id && !this.doneFor(x.id));
      if (remaining[0]) this.pick(remaining[0].id);
      else void this.router.navigateByUrl('/oeufs');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : tr('common.unexpected'));
    } finally {
      this.saving.set(false);
    }
  }
}
