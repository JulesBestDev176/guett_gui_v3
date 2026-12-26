import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, resource, signal } from '@angular/core';
import type { PlatformFarmPage, SubscriptionStateCode } from '@guettgui/contracts';
import { Api, messageOf } from '../core/api';
import { STATES } from '../core/format';
import { FarmTable } from '../ui/farm-table';

@Component({
  selector: 'ga-farms',
  imports: [FarmTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Élevages</h1>
    <form class="mt-5 flex max-w-[520px] gap-2" role="search" (submit)="$event.preventDefault(); search(box.value)">
      <label for="q" class="sr-only">Rechercher un élevage</label>
      <input #box id="q" type="search" class="field" placeholder="Nom de l’élevage, responsable ou téléphone" />
      <button class="btn">Rechercher</button>
    </form>
    <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="État de l’abonnement">
      <button type="button" class="chip" [attr.aria-pressed]="!state()" (click)="pick(undefined)">Tous</button>
      @for (s of states; track s.code) { <button type="button" class="chip" [attr.aria-pressed]="state() === s.code" (click)="pick(s.code)">{{ s.plural }}</button> }
    </div>
    <div class="mt-5">
      @if (data.error(); as e) { <p class="error" role="alert">{{ message(e) }}</p> }
      @else if (data.value(); as d) {
        @if (d.items.length) { <ga-farm-table [farms]="d.items" /> } @else { <p class="card hint">Aucun élevage ne correspond.</p> }
        <div class="mt-3 flex items-center justify-between">
          <p class="hint num">{{ d.total }} {{ d.total > 1 ? 'élevages' : 'élevage' }}</p>
          @if (d.total > d.pageSize) {
            <div class="flex items-center gap-2">
              <button type="button" class="btn" [disabled]="d.page === 1" (click)="page.set(d.page - 1)">Précédents</button>
              <button type="button" class="btn" [disabled]="d.page * d.pageSize >= d.total" (click)="page.set(d.page + 1)">Suivants</button>
            </div>
          }
        </div>
      } @else { <p class="hint">Chargement…</p> }
    </div>
  `,
})
export class FarmsPage {
  private readonly api = inject(Api);
  readonly etat = input<string>();
  protected readonly states = STATES;
  protected readonly message = messageOf;
  protected readonly q = signal('');
  protected readonly page = signal(1);
  protected readonly state = linkedSignal<SubscriptionStateCode | undefined>(() => STATES.find((s) => s.code === this.etat())?.code);
  protected readonly data = resource({
    params: () => ({ q: this.q(), state: this.state() ?? '', page: String(this.page()) }),
    loader: ({ params }) => this.api.get<PlatformFarmPage>(`/platform/farms?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  });

  protected search(q: string) {
    this.q.set(q.trim());
    this.page.set(1);
  }
  protected pick(state: SubscriptionStateCode | undefined) {
    this.state.set(state);
    this.page.set(1);
  }
}
