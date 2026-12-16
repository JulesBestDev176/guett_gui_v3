import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { BreedingGroup, HealthEpisode, RearingLot } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, Icon, PageHeader, type Option } from '../../../shared/ui';

const SYMPTOMS = ['Diarrhée', 'Abattement', 'Ne mange plus', 'Toux / éternuements', 'Difficulté à respirer', 'Yeux gonflés', 'Boiterie', 'Plumes ébouriffées', 'Torticolis', 'Paralysie', 'Mortalité brutale'];
const SEVERE = ['Mortalité brutale', 'Difficulté à respirer', 'Torticolis', 'Paralysie'];

/** Signaler un problème : on note ce qu'on voit. L'application ne calcule aucune dose (C-D-8). */
@Component({
  selector: 'gg-episode-new',
  imports: [FormsModule, Chips, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Signaler un problème" />
    <div class="page !pb-40">
      <label class="label" for="target">Lot ou groupe concerné</label>
      <select id="target" class="field" [ngModel]="targetSelection()" (ngModelChange)="targetSelection.set($event)">
        <optgroup label="Lots de poussins">
          @for (l of lots.data() ?? []; track l.id) { <option [value]="'LOT:' + l.id">{{ l.code }} · {{ l.current }} sujets</option> }
        </optgroup>
        <optgroup label="Groupes de reproducteurs">
          @for (g of groups.data() ?? []; track g.id) { <option [value]="'GROUP:' + g.id">{{ g.name }} · {{ g.males }} coq / {{ g.females }} poules</option> }
        </optgroup>
      </select>
      <span class="label mt-4">Ce que vous voyez</span>
      <gg-chips [options]="symptoms" [multiple]="true" [(values)]="selected" label="Signes" />
      @if (severe()) {
        <p class="alert alert-bad mt-4" role="alert"><gg-icon name="phone" [size]="20" />Signes graves : isolez les malades et appelez un vétérinaire sans attendre.</p>
      }
      <label class="label mt-4" for="sus">Vous pensez à… (facultatif)</label>
      <input id="sus" class="field" [(ngModel)]="suspicion" placeholder="Ex. : coccidiose" />
      <label class="label mt-4" for="note">Note</label>
      <textarea id="note" class="field" [(ngModel)]="note"></textarea>
      <p class="hint mt-3 px-1">Les traitements et doses viennent du vétérinaire ou de la notice ; l’application les note, elle ne les calcule pas.</p>
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!target() || !selected().length || save.isPending()" (click)="submit()">Signaler</button></div>
  `,
})
export class EpisodeNewPage {
  private readonly fmt = inject(Format);
  private readonly router = inject(Router);
  readonly lot = input<string>('');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly groups = query<BreedingGroup[]>(() => ['groups'], () => '/groups');
  protected readonly targetSelection = signal('');
  protected readonly target = computed(() => {
    const [kind, ref] = this.targetSelection().split(':');
    return ref && (kind === 'LOT' || kind === 'GROUP') ? { kind, ref } : null;
  });
  protected readonly selected = signal<string[]>([]);
  protected suspicion = '';
  protected note = '';
  protected readonly symptoms: Option<string>[] = SYMPTOMS.map((s) => ({ value: s, label: s }));
  protected readonly severe = computed(() => this.selected().some((s) => SEVERE.includes(s)));
  protected readonly save = command((api, body: unknown) => api.post<HealthEpisode>('/health/episodes', body), { success: () => 'Problème signalé à l’équipe' });

  constructor() {
    effect(() => {
      if (this.targetSelection()) return;
      const lots = this.lots.data();
      const groups = this.groups.data();
      if (!lots || !groups) return;
      const lot = lots.find((x) => x.id === this.lot()) ?? lots[0];
      const group = groups[0];
      if (lot) this.targetSelection.set(`LOT:${lot.id}`);
      else if (group) this.targetSelection.set(`GROUP:${group.id}`);
    });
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
