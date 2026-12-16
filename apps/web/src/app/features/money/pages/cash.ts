import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CashSummary } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { PageHeader, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-cash',
  imports: [FormsModule, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Caisse" backTo="/argent" />
    <div class="page">
      @if (q.data(); as cash) {
        @if (cash.opening; as opening) {
          <section class="hero" [class.hero-neutral]="(cash.balanceMinor ?? 0) < 0">
            <p class="hero-label">Espèces en caisse</p>
            <p class="hero-value mt-1">{{ fmt.money(cash.balanceMinor) }}</p>
            <p class="hint">Solde d’ouverture {{ fmt.money(opening.amountMinor) }} · {{ fmt.day(opening.date, { relative: false }) }}</p>
          </section>
          <h2 class="section-title">Mouvements de caisse</h2>
          <div class="card-flush">
            @for (entry of cash.movements; track entry.id) {
              <div class="row">
                <span class="row-main"><span class="row-title block">{{ entry.label }}</span><span class="row-sub">{{ fmt.day(entry.date, { relative: false }) }}</span></span>
                <span class="text-right tnum"><b class="block">{{ entry.amountMinor > 0 ? '+' : '' }}{{ fmt.money(entry.amountMinor) }}</b><span class="row-sub">Solde {{ fmt.money(entry.balanceMinor) }}</span></span>
              </div>
            } @empty { <p class="p-4 text-detail">Aucun mouvement depuis le comptage.</p> }
          </div>
        } @else {
          <section class="card">
            <h2 class="font-semibold">Compter les espèces en caisse</h2>
            <p class="hint mt-1">Compte les espèces disponibles maintenant. Les opérations déjà saisies sont comprises dans ce montant.</p>
            @if (session.canWrite()) {
              <label for="cash-opening" class="label mt-4">Montant compté ({{ fmt.currency().displaySymbol }})</label>
              <input id="cash-opening" class="field" [attr.inputmode]="fmt.currency().minorUnits ? 'decimal' : 'numeric'"
                [ngModel]="amount()" (ngModelChange)="amount.set($event)" />
              <button type="button" class="btn btn-primary mt-3 w-full" [disabled]="amountMinor() === null || opening.isPending()"
                (click)="saveOpening()">Enregistrer le solde d’ouverture</button>
            }
          </section>
        }
        <section class="card mt-4">
          <p class="font-semibold">Dépenses payées sur fonds personnels</p>
          <p class="tnum mt-1">{{ fmt.money(cash.personalSpentMinor) }}</p>
          <p class="hint mt-1">Ces dépenses figurent dans les finances et ne diminuent pas les espèces en caisse.</p>
        </section>
      } @else if (q.isError()) {
        <gg-state kind="error" message="Impossible de charger la caisse."><button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class CashPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly q = query<CashSummary>(() => ['cash'], () => '/money/cash');
  protected readonly amount = signal('');
  protected readonly amountMinor = computed(() => {
    const match = /^(\d+)(?:[,.](\d+))?$/.exec(this.amount().trim());
    const digits = this.fmt.currency().minorUnits;
    if (!match || (match[2]?.length ?? 0) > digits) return null;
    const minor = Number(match[1] + (match[2] ?? '').padEnd(digits, '0'));
    return Number.isSafeInteger(minor) && minor <= 2147483647 ? minor : null;
  });
  protected readonly opening = command((api, amountMinor: number) => api.post('/money/cash/opening', { amountMinor }), {
    success: () => 'Solde d’ouverture enregistré',
  });

  protected saveOpening() {
    const value = this.amountMinor();
    if (value === null || this.opening.isPending() || this.q.data()?.opening) return;
    this.opening.mutate(value);
  }
}
