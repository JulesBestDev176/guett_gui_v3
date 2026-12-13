import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { Animal, Breed, BreedingGroup } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Chips, PageHeader, Segmented, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-animal-new',
  imports: [FormsModule, Chips, PageHeader, Segmented],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Ajouter un animal" />
    <div class="page !pb-40">
      <gg-segmented [options]="[{ value: 'FEMALE', label: 'Poule' }, { value: 'MALE', label: 'Coq' }]" [(value)]="sex" label="Sexe" />
      <span class="label mt-4">Race</span>
      <gg-chips [options]="breedOptions()" [(value)]="breedId" label="Race" />
      <span class="label mt-4">Origine</span>
      <gg-chips [options]="origins" [(value)]="origin" label="Origine" />
      <label class="label mt-4" for="tag">Numéro (bague)</label>
      <input id="tag" class="field" [(ngModel)]="tag" placeholder="Laisser vide pour un numéro automatique" />
      @if (origin() === 'PURCHASED') {
        <label class="label mt-4" for="sup">Vendeur</label>
        <input id="sup" class="field" [(ngModel)]="supplier" />
        <label class="label mt-4" for="price">Prix payé ({{ fmt.currency().displaySymbol }})</label>
        <input id="price" class="field" inputmode="numeric" [(ngModel)]="price" />
        <p class="hint mt-1 px-1">Le prix est ajouté aux dépenses.</p>
      }
      <label class="label mt-4" for="date">{{ origin() === 'PURCHASED' ? 'Arrivé le' : 'Né le' }}</label>
      <input id="date" class="field" type="date" [max]="fmt.today()" [(ngModel)]="date" />
      <label class="label mt-4" for="grp">Groupe</label>
      <select id="grp" class="field" [(ngModel)]="groupId"><option [ngValue]="null">Pas encore</option>@for (g of groupsOfBreed(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }</select>
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!breedId() || save.isPending()" (click)="submit()">Ajouter</button></div>
  `,
})
export class AnimalNewPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  protected readonly sex = signal<'MALE' | 'FEMALE' | null>('FEMALE');
  protected readonly breedId = signal<string | null>(null);
  protected readonly origin = signal<string | null>('PURCHASED');
  protected tag = '';
  protected supplier = '';
  protected price = '';
  protected date = this.fmt.today();
  protected groupId: string | null = null;
  private readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  private readonly groups = query<BreedingGroup[]>(() => ['groups'], () => '/groups');
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly groupsOfBreed = computed(() => (this.groups.data() ?? []).filter((g) => g.breedId === this.breedId()));
  protected readonly origins: Option<string>[] = [{ value: 'PURCHASED', label: 'Acheté' }, { value: 'BORN_ON_FARM', label: 'Né ici' }, { value: 'INITIAL_IMPORT', label: 'Déjà là' }];
  protected readonly save = command((api, body: unknown) => api.post<Animal>('/animals', body), { success: (a) => `${a.tag} ajouté` });

  constructor() {
    effect(() => { const b = this.breeds.data(); if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id); });
  }

  submit() {
    const purchased = this.origin() === 'PURCHASED';
    this.save.mutate(
      {
        tag: this.tag.trim() || undefined, sex: this.sex(), breedId: this.breedId(), origin: this.origin(),
        hatchedOn: purchased ? undefined : this.date, acquiredOn: purchased ? this.date : undefined,
        supplierName: purchased && this.supplier.trim() ? this.supplier.trim() : undefined,
        priceMinor: purchased && +this.price > 0 ? Math.round(+this.price) : undefined, groupId: this.groupId ?? undefined,
      },
      { onSuccess: (a) => void this.router.navigate(['/animaux', a.id], { replaceUrl: true }) },
    );
  }
}
