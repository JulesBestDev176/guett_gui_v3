import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { Breed, BreederPool, HealthEpisode, RearingLot } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader } from '../../../shared/ui';

@Component({
  selector: 'gg-episode-new',
  imports: [FormsModule, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Signaler un problème" />
    <div class="page !pb-40">
      <label class="label" for="lot">Lot ou groupe concerné</label>
      <select id="lot" class="field" [ngModel]="selection()" (ngModelChange)="selection.set($event)">
        <option value="" disabled>Choisir un lot ou un groupe</option>
        <optgroup label="Lots de poussins">
          @for (l of lots.data() ?? []; track l.id) {
            <option [value]="'LOT:' + l.id">{{ l.code }} · {{ l.current }} sujets</option>
          }
        </optgroup>
        <optgroup label="Groupes de reproducteurs">
          @for (g of pools.data() ?? []; track g.id) {
            <option [value]="'BREEDER_POOL:' + g.id">{{ breedName(g.breedId) }} · {{ g.males }} coq(s), {{ g.females }} poule(s)</option>
          }
        </optgroup>
      </select>

      <span class="label mt-4">Ce que vous voyez</span>
      <div class="card-flush mt-1">
        @for (s of selected(); track s; let i = $index) {
          <div class="row !min-h-14">
            <span class="row-main font-medium">{{ s }}</span>
            <button type="button" class="ml-2 shrink-0" (click)="remove(i)" aria-label="Supprimer">
              <gg-icon name="close" [size]="18" color="var(--color-detail)" />
            </button>
          </div>
        }
        <div class="row !min-h-14 gap-2">
          <input #inp class="flex-1 bg-transparent text-[15px] outline-none placeholder:text-detail"
            [(ngModel)]="customInput" placeholder="{{ selected().length ? 'Ajouter un autre signe...' : 'Ex. : diarrhee, abattement...' }}"
            (keydown.enter)="add()" />
          <button type="button" class="shrink-0 text-[13px] font-medium text-accent disabled:opacity-30"
            [disabled]="!customInput.trim()" (click)="add()">
            <gg-icon name="plus" [size]="20" />
          </button>
        </div>
      </div>

      <label class="label mt-4" for="sus">Vous pensez a... (facultatif)</label>
      <input id="sus" class="field" [(ngModel)]="suspicion" placeholder="Ex. : coccidiose" />
      <label class="label mt-4" for="note">Note</label>
      <textarea id="note" class="field" [(ngModel)]="note"></textarea>
    </div>
    <div class="bottom-bar">
      <button class="btn btn-primary" [disabled]="!target() || !selected().length || save.isPending()" (click)="submit()">
        {{ save.isPending() ? 'Envoi...' : 'Signaler' }}
      </button>
    </div>
  `,
})
export class EpisodeNewPage {
  private readonly fmt = inject(Format);
  private readonly router = inject(Router);
  readonly lot = input<string>('');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly pools = query<BreederPool[]>(() => ['breeder-pools'], () => '/breeder-pools');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly selection = signal('');
  protected readonly target = computed(() => {
    const [kind, ref] = this.selection().split(':');
    return ref && (kind === 'LOT' || kind === 'BREEDER_POOL') ? { kind, ref } : null;
  });
  protected readonly selected = signal<string[]>([]);
  protected customInput = '';
  protected suspicion = '';
  protected note = '';
  protected readonly save = command((api, body: unknown) => api.post<HealthEpisode>('/health/episodes', body), { success: () => 'Probleme signale' });

  constructor() {
    effect(() => {
      if (this.selection()) return;
      const lots = this.lots.data();
      const lot = lots?.find((item) => item.id === this.lot()) ?? lots?.[0];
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

  remove(i: number) {
    this.selected.update((l) => l.filter((_, idx) => idx !== i));
  }

  submit() {
    const target = this.target();
    if (!target) return;
    this.save.mutate(
      { target, startedOn: this.fmt.today(), symptoms: this.selected(), suspicion: this.suspicion.trim() || undefined, note: this.note.trim() || undefined },
      { onSuccess: (e) => void this.router.navigate(['/sante/episodes', e.id], { replaceUrl: true }) },
    );
  }
}
