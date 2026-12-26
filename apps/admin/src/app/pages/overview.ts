import { ChangeDetectionStrategy, Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PlatformOverview } from '@guettgui/contracts';
import { Api, messageOf } from '../core/api';
import { amount, STATES } from '../core/format';
import { FarmTable } from '../ui/farm-table';

@Component({
  selector: 'ga-overview',
  imports: [RouterLink, FarmTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Vue d’ensemble</h1>
    @if (data.error(); as e) { <p class="error mt-6" role="alert">{{ message(e) }}</p> }
    @else if (data.value(); as d) {
      <div class="mt-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <section class="card">
          <h2>Encaissé en {{ monthLabel(d.month) }}</h2>
          @for (r of d.revenue; track r.currency.code) {
            <p class="num mt-3 text-[28px] font-bold leading-tight tracking-tight">{{ amount(r.amountMinor, r.currency) }}</p>
            <p class="hint">{{ r.count }} {{ r.count > 1 ? 'paiements' : 'paiement' }}</p>
          } @empty { <p class="hint mt-3">Aucun paiement noté ce mois-ci.</p> }
        </section>
        <section class="card">
          <h2>Élevages par état</h2>
          <div class="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
            @for (s of states; track s.code) {
              <a routerLink="/elevages" [queryParams]="{ etat: s.code }" class="-mx-2 rounded-xl px-2 py-1.5 no-underline hover:bg-canvas">
                <span class="num block text-[22px] font-bold leading-tight">{{ d.counts[s.code] }}</span><span class="hint">{{ s.plural }}</span>
              </a>
            }
          </div>
        </section>
      </div>
      <h2 class="mb-3 mt-8">À relancer</h2>
      @if (d.toRenew.length) { <ga-farm-table [farms]="d.toRenew" /> }
      @else { <p class="card hint">Aucun abonnement ne se termine dans les prochains jours.</p> }
    } @else { <p class="hint mt-6">Chargement…</p> }
  `,
})
export class OverviewPage {
  private readonly api = inject(Api);
  protected readonly data = resource({ loader: () => this.api.get<PlatformOverview>('/platform/overview') });
  protected readonly states = STATES;
  protected readonly amount = amount;
  protected readonly message = messageOf;
  protected monthLabel(m: string) {
    return new Intl.DateTimeFormat('fr', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));
  }
}
