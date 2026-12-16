import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { AgeBracketDto, PriceItemDto } from '@guettgui/contracts';
import { Api, ApiError } from '../../../core/api/api';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Toasts } from '../../../core/ui/toast';
import { Icon, PageHeader, Segmented, Sheet, StateView, type Option } from '../../../shared/ui';
import { articlesFrom, bracketsQuery, breedsQuery, type Article } from '../data-access/sales';

type Unit = 'd' | 'w' | 'm';

function toMinDays(count: number, unit: Unit): number {
  if (unit === 'w') return count * 7;
  if (unit === 'm') return count * 30;
  return count;
}

/** Génère le label affiché à partir du nombre et de l'unité choisie par l'utilisateur. */
function toLabel(count: number, unit: Unit): string {
  if (unit === 'd') return count === 1 ? '1 jour' : `${count} jours`;
  if (unit === 'w') return count === 1 ? '1 semaine' : `${count} semaines`;
  return count === 1 ? '1 mois' : `${count} mois`;
}


@Component({
  selector: 'gg-prices',
  imports: [FormsModule, Icon, PageHeader, Segmented, Sheet, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Prix" />
    <div class="page">
      <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else {
        @if (pricedArticles().length) {
          <div class="card-flush mt-3">
            @for (a of pricedArticles(); track a.key) {
              <button type="button" class="row" [disabled]="!session.canWrite()" (click)="startEdit(a)">
                <span class="row-main row-title">{{ a.label }}</span>
                <span class="flex items-center gap-2">
                  <b class="tnum">{{ fmt.money(priceOf(a)!.unitPriceMinor) }}</b>
                  @if (session.canWrite()) { <gg-icon name="edit" [size]="16" class="text-detail" /> }
                </span>
              </button>
            }
          </div>
        } @else {
          <p class="hint mt-4 px-1 text-center">Aucun prix défini. Ajoutez-en un ci-dessous.</p>
        }
        @if (session.canWrite()) {
          <button class="btn btn-outline mt-4 w-full" (click)="startAdd()">
            <gg-icon name="plus" [size]="20" />Ajouter un prix
          </button>
        }
      }
      <div class="h-20" aria-hidden="true"></div>
    </div>

    <!-- Sheet édition -->
    <gg-sheet [open]="!!editing()" (openChange)="!$event && closeEdit()" [title]="'Prix · ' + (editing()?.label ?? '')">
      @if (editingPriceId()) {
        <p class="hint mb-3 px-1">Prix actuel : <b class="text-ink">{{ fmt.money(+value) }}</b></p>
      }
      <label class="label" for="p">{{ editingPriceId() ? 'Nouveau prix' : 'Prix' }} ({{ fmt.currency().displaySymbol }})</label>
      <input id="p" class="field tnum text-[22px]" inputmode="numeric" [(ngModel)]="value" />
      <label class="label mt-3" for="from">À partir du</label>
      <input id="from" class="field" type="date" [(ngModel)]="from" />
      <button class="btn btn-primary mt-4 w-full" [disabled]="!(+value > 0) || mutate.isPending()" (click)="saveEdit()">
        {{ mutate.isPending() ? 'Enregistrement\u2026' : 'Enregistrer' }}
      </button>
      @if (editingPriceId()) {
        @if (confirmDeletePrice()) {
          <p class="mt-4 text-center text-[13px] text-bad">Supprimer ce prix définitivement ?</p>
          <div class="mt-2 flex gap-2">
            <button class="btn btn-outline flex-1" (click)="confirmDeletePrice.set(false)">Annuler</button>
            <button class="btn btn-danger flex-1" [disabled]="delPrice.isPending()" (click)="submitDeletePrice()">
              {{ delPrice.isPending() ? 'Suppression\u2026' : 'Confirmer' }}
            </button>
          </div>
        } @else {
          <button class="btn btn-danger mt-3 w-full" (click)="confirmDeletePrice.set(true)">Supprimer ce prix</button>
        }
      }
    </gg-sheet>

    <!-- Sheet ajout -->
    <gg-sheet [(open)]="addOpen" title="Nouveau prix">

      <!-- Type de produit -->
      <label class="label" for="add-product">Type</label>
      <select id="add-product" class="field" [(ngModel)]="addProduct" (ngModelChange)="onProductChange()">
        <option value="BIRD">Poulets</option>
        <option value="HATCHING_EGG">Œufs à couver</option>
        <option value="TABLE_EGG">Œufs à manger</option>
      </select>

      <!-- Race -->
      <label class="label mt-3" for="add-breed">Race</label>
      <select id="add-breed" class="field" [(ngModel)]="addBreedId">
        <option [ngValue]="null">Toutes les races</option>
        @for (b of breedOptions(); track b.value) {
          <option [value]="b.value">{{ b.label }}</option>
        }
      </select>

      <!-- Tranche d'âge (uniquement pour les poulets) -->
      @if (addProduct === 'BIRD') {
        <label class="label mt-3" for="add-bracket">Tranche d'âge</label>
        <select id="add-bracket" class="field" [(ngModel)]="addBracketId"
          (ngModelChange)="addBracketIdSig.set($event); confirmDeleteBracket.set(false)">
          @for (b of brackets.data() ?? []; track b.id) {
            <option [value]="b.id">{{ b.label }}</option>
          }
          <option value="__new__">+ Nouvelle tranche\u2026</option>
        </select>

        <!-- Supprimer tranche existante -->
        @if (addBracketIdSig() !== '__new__' && addBracketIdSig()) {
          @if (confirmDeleteBracket()) {
            <p class="mt-2 text-center text-[13px] text-bad">Supprimer cette tranche définitivement ?</p>
            <div class="mt-1 flex gap-2">
              <button class="btn btn-outline flex-1 text-[14px]" (click)="confirmDeleteBracket.set(false)">Annuler</button>
              <button class="btn btn-danger flex-1 text-[14px]" [disabled]="delBracket.isPending()" (click)="submitDeleteBracket()">
                {{ delBracket.isPending() ? 'Suppression\u2026' : 'Confirmer' }}
              </button>
            </div>
          } @else {
            <button class="btn btn-danger mt-2 w-full text-[14px]" (click)="confirmDeleteBracket.set(true)">Supprimer cette tranche</button>
          }
        }

        <!-- Nouvelle tranche -->
        @if (addBracketIdSig() === '__new__') {
          <div class="card mt-3">
            <p class="label mb-2">Définir la tranche d'âge</p>
            <div class="flex gap-2">
              <input type="number" class="field w-24 tnum" [(ngModel)]="newCount" [min]="1" [max]="9999" />
              <select class="field flex-1" [(ngModel)]="newUnit">
                <option value="d">jour(s)</option>
                <option value="w">semaine(s)</option>
                <option value="m">mois</option>
              </select>
            </div>
            @if (newCount >= 1) {
              <p class="hint mt-2 px-1">Tranche : <b>{{ newLabelPreview }}</b></p>
              @if (conflictingBracket) {
                <p class="error-text mt-1" role="alert">« {{ conflictingBracket.label }} » existe déjà.</p>
              }
            }
          </div>
        }
      }

      <!-- Prix -->
      <label class="label mt-3" for="add-price">Prix ({{ fmt.currency().displaySymbol }})</label>
      <input id="add-price" class="field tnum text-[22px]" inputmode="numeric" [(ngModel)]="addValue" />

      <!-- Date -->
      <label class="label mt-3" for="add-from">À partir du</label>
      <input id="add-from" class="field" type="date" [(ngModel)]="addFrom" />

      @if (existingAddPrice) {
        <div class="alert alert-bad mt-3" role="alert">
          Un prix de <b>{{ fmt.money(existingAddPrice.unitPriceMinor) }}</b> existe déjà. Supprimez-le via la liste.
        </div>
      }
      @if (addError()) {
        <div class="alert alert-bad mt-3" role="alert">{{ addError() }}</div>
      }

      <button class="btn btn-primary mt-4 w-full"
        [disabled]="!canSaveAdd || addBusy()"
        (click)="saveAdd()">
        {{ addBusy() ? 'Enregistrement\u2026' : 'Enregistrer' }}
      </button>
    </gg-sheet>
  `,
})
export class PricesPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly qc = inject(QueryClient);
  private readonly toasts = inject(Toasts);
  private readonly breeds = breedsQuery();
  protected readonly brackets = bracketsQuery();
  protected readonly q = query<PriceItemDto[]>(() => ['prices'], () => '/prices');
  protected readonly breedId = signal<string | null>(null);

  // Édition
  protected readonly editing = signal<Article | null>(null);
  protected value = '';
  protected from = this.fmt.today();
  protected readonly editingPriceId = signal<string | null>(null);
  protected readonly confirmDeletePrice = signal(false);
  protected readonly mutate = command(
    (api, body: unknown) => api.post('/prices', body),
    { success: () => 'Prix enregistré' },
  );
  protected readonly delPrice = command(
    (api, id: string) => api.delete(`/prices/${id}`),
    { success: () => 'Prix supprimé' },
  );

  // Ajout
  protected readonly addOpen = signal(false);
  protected addProduct: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG' = 'BIRD';
  protected addBreedId: string | null = null;
  protected addBracketId = '';
  protected readonly addBracketIdSig = signal('');
  protected newCount = 1;
  protected newUnit: Unit = 'w';
  protected addValue = '';
  protected addFrom = this.fmt.today();
  protected readonly addBusy = signal(false);
  protected readonly addError = signal<string | null>(null);
  protected readonly confirmDeleteBracket = signal(false);
  protected readonly delBracket = command(
    (api, id: string) => api.delete(`/age-brackets/${id}`),
    { success: () => 'Tranche supprimée' },
  );

  protected readonly breedOptions = computed<Option<string | null>[]>(() =>
    (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })),
  );

  /** Liste complète des articles (pour le sheet d'ajout). */
  protected readonly articles = computed(() => articlesFrom(this.brackets.data() ?? []));

  /** Articles ayant un prix actif pour la race sélectionnée (pour la liste principale). */
  protected readonly pricedArticles = computed(() => {
    const t = this.fmt.today();
    const prices = this.q.data() ?? [];
    const breedId = this.breedId();
    return articlesFrom(this.brackets.data() ?? []).filter((a) =>
      prices.some((p) =>
        (p.breedId === breedId || p.breedId === null) &&
        p.product === a.product &&
        p.ageBracketId === a.ageBracketId &&
        p.validFrom <= t &&
        (!p.validTo || p.validTo >= t),
      ),
    );
  });

  constructor() {
    effect(() => {
      const b = this.breeds.data();
      if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id);
    });
  }

  // Getters pour la nouvelle tranche (évalués à chaque CD via zone.js)
  protected get newMinDaysPreview(): number { return toMinDays(this.newCount, this.newUnit); }
  protected get newLabelPreview(): string { return toLabel(this.newCount, this.newUnit); }
  protected get newCode(): string { return `${this.newCount}${this.newUnit.toUpperCase()}`; }

  protected get conflictingBracket(): AgeBracketDto | undefined {
    return (this.brackets.data() ?? []).find((b) => b.code === this.newCode);
  }

  protected get existingAddPrice(): PriceItemDto | undefined {
    if (!this.q.data()) return undefined;
    const t = this.fmt.today();
    const bracketId = this.addBracketIdSig() !== '__new__' ? this.addBracketIdSig() : null;
    if (this.addProduct === 'BIRD' && !bracketId) return undefined;
    return this.q.data()!.find((p) =>
      p.breedId === (this.addBreedId ?? null) &&
      p.product === this.addProduct &&
      p.ageBracketId === (this.addProduct === 'BIRD' ? bracketId : null) &&
      p.validFrom <= t && (!p.validTo || p.validTo >= t),
    );
  }

  protected get canSaveAdd(): boolean {
    return +this.addValue > 0 &&
      !this.existingAddPrice &&
      (this.addProduct !== 'BIRD' || (
        !!this.addBracketId &&
        (this.addBracketId !== '__new__' || (!this.conflictingBracket && this.newCount >= 1))
      ));
  }

  priceOf(a: Article) {
    const t = this.fmt.today();
    return (this.q.data() ?? [])
      .filter((p) =>
        (p.breedId === this.breedId() || p.breedId === null) &&
        p.product === a.product &&
        p.ageBracketId === a.ageBracketId &&
        p.validFrom <= t &&
        (!p.validTo || p.validTo >= t),
      )
      .sort((x, y) => (x.breedId === null ? 1 : 0) - (y.breedId === null ? 1 : 0))[0];
  }

  startEdit(a: Article) {
    const existing = this.priceOf(a);
    this.value = String(existing?.unitPriceMinor ?? '');
    this.from = this.fmt.today();
    this.editingPriceId.set(existing?.id ?? null);
    this.confirmDeletePrice.set(false);
    this.editing.set(a);
  }

  closeEdit() {
    this.editing.set(null);
    this.editingPriceId.set(null);
    this.confirmDeletePrice.set(false);
  }

  saveEdit() {
    const a = this.editing()!;
    this.mutate.mutate(
      { breedId: this.breedId(), product: a.product, ageBracketId: a.ageBracketId, sex: 'MIXED', unitPriceMinor: Math.round(+this.value), validFrom: this.from },
      { onSuccess: () => this.closeEdit() },
    );
  }

  submitDeletePrice() {
    this.delPrice.mutate(this.editingPriceId()!, { onSuccess: () => this.closeEdit() });
  }

  startAdd() {
    this.addProduct = 'BIRD';
    this.addBreedId = this.breedId();
    this.addBracketId = this.brackets.data()?.[0]?.id ?? '__new__';
    this.addBracketIdSig.set(this.addBracketId);
    this.newCount = 1;
    this.newUnit = 'w';
    this.addValue = '';
    this.addFrom = this.fmt.today();
    this.addError.set(null);
    this.confirmDeleteBracket.set(false);
    this.addOpen.set(true);
  }

  onProductChange() {
    if (this.addProduct === 'BIRD') {
      this.addBracketId = this.brackets.data()?.[0]?.id ?? '__new__';
      this.addBracketIdSig.set(this.addBracketId);
    }
  }

  submitDeleteBracket() {
    const deletedId = this.addBracketId;
    this.delBracket.mutate(deletedId, {
      onSuccess: () => {
        const next = this.brackets.data()?.find((b) => b.id !== deletedId)?.id ?? '__new__';
        this.addBracketId = next;
        this.addBracketIdSig.set(next);
        this.confirmDeleteBracket.set(false);
      },
    });
  }

  async saveAdd() {
    this.addError.set(null);
    this.addBusy.set(true);
    try {
      let ageBracketId: string | null = null;
      if (this.addProduct === 'BIRD') {
        if (this.addBracketId === '__new__') {
          const bracket = await this.api.post<AgeBracketDto>('/age-brackets', {
            code: this.newCode,
            minDays: this.newMinDaysPreview,
            maxDays: null,
            label: this.newLabelPreview,
          });
          ageBracketId = bracket.id;
        } else {
          ageBracketId = this.addBracketId;
        }
      }
      await this.api.post('/prices', {
        breedId: this.addBreedId,
        product: this.addProduct,
        ageBracketId,
        sex: 'MIXED',
        unitPriceMinor: Math.round(+this.addValue),
        validFrom: this.addFrom,
      });
      void this.qc.invalidateQueries();
      this.toasts.show('Prix enregistré');
      this.addOpen.set(false);
    } catch (e) {
      this.addError.set(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.addBusy.set(false);
    }
  }
}
