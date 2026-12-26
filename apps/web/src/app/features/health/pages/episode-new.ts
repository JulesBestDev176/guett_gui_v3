import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Breed, BreederPool, HealthEpisode, RearingLot } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { DateField, Icon, PageHeader, SelectField, TextField } from '../../../shared/ui';

const COMMON_SIGNS = ['Diarrhée', 'Abattement', 'Mange peu', 'Tousse', 'Boite', 'Perd ses plumes'];

@Component({
  selector: 'gg-episode-new',
  imports: [DateField, Icon, PageHeader, SelectField, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Signaler un problème" />
    <div class="page !pb-40">
      <gg-select-field fieldId="lot" label="Lot ou groupe concerné" icon="hen" [options]="targets()" [(value)]="selection" />

      <span class="label mt-4">Ce que vous voyez</span>
      <div class="flex flex-wrap gap-2" role="group" aria-label="Signes vus">
        @for (s of signs(); track s) { <button type="button" class="chip" [attr.aria-pressed]="selected().includes(s)" (click)="toggle(s)">{{ s }}</button> }
      </div>
      <form class="mt-3 flex items-center gap-2" (submit)="$event.preventDefault(); add()">
        <gg-text-field class="flex-1" label="Autre signe" [(value)]="customInput" />
        <button class="flex size-[52px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong bg-white text-brand-text disabled:opacity-40" aria-label="Ajouter ce signe" [disabled]="!customInput.trim()"><gg-icon name="plus" [size]="22" /></button>
      </form>
      <gg-text-field class="mt-3" fieldId="sus" label="Vous pensez à" hint="Facultatif, par exemple : coccidiose" [(value)]="suspicion" />
      <gg-date-field class="mt-3" label="Depuis quand" [(value)]="startedOn" [max]="fmt.today()" />
      <label class="label mt-3" for="note">Note</label>
      <textarea id="note" class="field" rows="2" [value]="note" (input)="note = $any($event.target).value"></textarea>
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!target() || !selected().length || save.isPending()" (click)="submit()">
        {{ save.isPending() ? 'Envoi…' : 'Signaler' }}
      </button>
    </div>
  `,
})
export class EpisodeNewPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  readonly lot = input<string>('');
  readonly groupe = input<string>('');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly selection = signal('');
  protected readonly target = computed(() => {
    const [kind, ref] = this.selection().split(':');
    return ref && (kind === 'LOT' || kind === 'BREEDER_POOL') ? { kind, ref } : null;
  });
  protected readonly selected = signal<string[]>([]);
  /** Signes courants à toucher, puis ceux que la personne a ajoutés. */
  protected readonly signs = computed(() => [...COMMON_SIGNS, ...this.selected().filter((s) => !COMMON_SIGNS.includes(s))]);
  protected readonly targets = computed(() => [
    ...(this.lots.data() ?? []).map((l) => ({ value: 'LOT:' + l.id, label: `${l.code}, ${l.current} sujets` })),
    ...(this.pools.data() ?? []).map((g) => ({ value: 'BREEDER_POOL:' + g.id, label: `Reproducteurs ${this.breedName(g.breedId)}` })),
  ]);
  protected readonly startedOn = signal<LocalDate>(this.fmt.today());
  protected customInput = '';
  protected suspicion = '';
  protected note = '';
  protected readonly save = command((api, body: unknown) => api.post<HealthEpisode>('/health/episodes', body), { success: () => 'Problème signalé' });

  constructor() {
    effect(() => {
      if (this.selection()) return;
      const lots = this.lots.data();
      const lot = lots?.find((item) => item.id === this.lot()) ?? lots?.[0];
      const asked = this.pools.data()?.find((g) => g.id === this.groupe());
      if (this.groupe() && !asked && this.pools.isPending()) return;
      if (asked) return this.selection.set('BREEDER_POOL:' + asked.id);
      const group = this.pools.data()?.[0];
      if (lot) this.selection.set('LOT:' + lot.id);
      else if (!this.lots.isPending() && group) this.selection.set('BREEDER_POOL:' + group.id);
    });
  }

  protected breedName(id: string) {
    return this.breeds.data()?.find((breed) => breed.id === id)?.name ?? 'Reproducteurs';
  }

  add() {
    const v = this.customInput.trim();
    if (!v) return;
    this.selected.update((l) => l.includes(v) ? l : [...l, v]);
    this.customInput = '';
  }

  toggle(sign: string) {
    this.selected.update((l) => (l.includes(sign) ? l.filter((x) => x !== sign) : [...l, sign]));
  }

  submit() {
    const target = this.target();
    if (!target) return;
    this.save.mutate(
      { target, startedOn: this.startedOn(), symptoms: this.selected(), suspicion: this.suspicion.trim() || undefined, note: this.note.trim() || undefined },
      { onSuccess: (e) => void this.router.navigate(['/sante/episodes', e.id], { replaceUrl: true }) },
    );
  }
}
