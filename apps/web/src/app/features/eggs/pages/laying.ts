import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { Breed, BreedingGroup, EggCollection } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { ApiError } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, StateView, Stepper } from '../../../shared/ui';

/** Maquette « Ponte » : un groupe, un gros compteur, des raccourcis, puis « Enregistrer N ». */
@Component({
  selector: 'gg-laying',
  imports: [Icon, LabelPipe, PageHeader, RouterLink, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Ponte" backTo="/" />
    <div class="page !pb-40">
      <div class="flex gap-2">
        @for (d of dates(); track d.value) {
          <button type="button" class="chip" [attr.aria-pressed]="date() === d.value" (click)="date.set(d.value)">{{ d.label }}</button>
        }
      </div>
      <label class="mt-3 block text-[14px] font-medium" for="collection-date">
        {{ 'laying' | label: 'date' }}
        <input id="collection-date" class="field mt-1" type="date" [value]="date()" [max]="maxDate()" (change)="setDate($event)" />
      </label>

      <h2 class="section-title">Groupe</h2>
      @if (groups.isPending()) {
        <gg-state kind="loading" />
      } @else if (groups.isError()) {
        <gg-state kind="error" [message]="'laying' | label: 'groupsError'">
          <button retry class="btn btn-outline" (click)="groups.refetch()">{{ 'common' | label: 'retry' }}</button>
        </gg-state>
      } @else if (!groups.data()?.length) {
        <gg-state [title]="'laying' | label: 'noGroupsTitle'" [message]="'laying' | label: 'noGroupsMessage'" icon="hen">
          <a class="btn btn-outline" routerLink="/reproducteurs">{{ 'laying' | label: 'createGroup' }}</a>
        </gg-state>
      } @else {
        <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Groupe">
          @for (g of groups.data() ?? []; track g.id) {
            <button type="button" role="radio" class="choice relative !items-center !text-center" [attr.aria-checked]="groupId() === g.id" (click)="pick(g.id)">
              @if (doneFor(g.id); as c) { <span class="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-good text-white"><gg-icon name="check" [size]="13" [stroke]="3" /></span> }
              <span class="text-[22px] font-semibold">{{ g.code }}</span>
              <span class="text-[14px] text-text">{{ g.noMale ? 'sans coq' : breedName(g.breedId) }}</span>
            </button>
          }
        </div>
      }
      @if (selected()?.noMale) { <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />Pas de coq dans ce groupe : ces œufs iront à la vente ou à la maison, pas en couveuse.</p> }
      @if (doneFor(groupId() ?? ''); as c) { <p class="alert alert-soon mt-3"><gg-icon name="edit" [size]="20" />Déjà saisi par {{ c.meta.createdBy.name }} ({{ c.collected }} œufs). Vous allez corriger ce chiffre.</p> }

      <div class="card mt-4 py-6">
        <p class="mb-4 text-center text-[15px] text-text">Œufs ramassés</p>
        <gg-stepper size="lg" [(value)]="collected" label="Œufs ramassés" [max]="10000" />
        <div class="mt-5 flex justify-center gap-2">
          @for (n of quick(); track n) { <button type="button" class="chip !min-w-12 !px-0 tnum" [attr.aria-pressed]="collected() === n" (click)="collected.set(n)">{{ n }}</button> }
        </div>
      </div>

      <div class="card mt-3 flex items-center justify-between">
        <div><p class="font-medium">Abîmés</p><p class="hint">Cassés, fêlés, sales</p></div>
        <gg-stepper [(value)]="damaged" label="Œufs abîmés" [max]="collected()" />
      </div>
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!groupId() || saving()" (click)="save()">{{ saving() ? 'Enregistrement…' : 'Enregistrer ' + collected() }}</button>
    </div>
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
  protected readonly groupId = signal<string | null>(null);
  protected readonly collected = signal(0);
  protected readonly damaged = signal(0);
  protected readonly saving = signal(false);
  protected readonly groups = query<BreedingGroup[]>(() => ['groups'], () => '/groups');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly done = query<EggCollection[]>(() => ['egg-collections', this.date()], () => '/egg-collections', () => ({ date: this.date() }));
  protected readonly selected = computed(() => this.groups.data()?.find((g) => g.id === this.groupId()) ?? null);

  setDate(event: Event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.value) this.date.set(target.value as LocalDate);
  }

  protected readonly dates = computed(() => {
    const t = this.fmt.today();
    return [{ value: t, label: 'Aujourd’hui' }, { value: addDays(t, -1), label: 'Hier' }, { value: addDays(t, -2), label: this.fmt.day(addDays(t, -2), { relative: false }) }];
  });

  /** Raccourcis autour de la ponte habituelle du groupe. */
  protected readonly quick = computed(() => {
    const g = this.selected();
    const base = g ? Math.max(3, g.females) : 5;
    return [base - 2, base - 1, base, base + 1, base + 2].filter((n) => n >= 0);
  });

  constructor() {
    // Premier groupe pas encore saisi, choisi d'office.
    effect(() => {
      const gs = this.groups.data();
      if (gs && !this.groupId()) {
        const next = gs.find((g) => !this.doneFor(g.id)) ?? gs[0];
        if (next) this.pick(next.id);
      }
    });
  }

  doneFor(groupId: string) {
    return this.done.data()?.find((c) => c.groupId === groupId) ?? null;
  }

  breedName(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }

  pick(id: string) {
    this.groupId.set(id);
    const existing = this.doneFor(id);
    const g = this.groups.data()?.find((x) => x.id === id);
    this.collected.set(existing?.collected ?? Math.max(0, g?.females ?? 0));
    this.damaged.set(existing?.damaged ?? 0);
  }

  async save() {
    const g = this.selected();
    if (!g) return;
    this.saving.set(true);
    try {
      const r = await this.outbox.send('/egg-collections', { date: this.date(), groupId: g.id, collected: this.collected(), damaged: this.damaged() }, `Ponte groupe ${g.code} : ${this.collected()} œufs`);
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? `Groupe ${g.code} gardé sur le téléphone, envoi au retour du réseau` : `${this.collected()} œufs enregistrés · groupe ${g.code}`, r.queued ? 'info' : 'ok');
      const remaining = (this.groups.data() ?? []).filter((x) => x.id !== g.id && !this.doneFor(x.id));
      if (remaining[0]) this.pick(remaining[0].id);
      else void this.router.navigateByUrl('/');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.saving.set(false);
    }
  }
}
