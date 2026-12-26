import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { QueryClient } from '@tanstack/angular-query-experimental';
import type { RearingLot } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { ApiError } from '../../../core/api/api';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { Chips, DateField, PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';

/** Décès en deux gestes : le lot, le nombre. La cause est facultative. Fonctionne hors ligne. */
@Component({
  selector: 'gg-death',
  imports: [Chips, DateField, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Noter un décès" />
    <div class="page !pb-40">
      @if (lots.data(); as list) {
        <span class="label">Lot</span>
        <div class="flex flex-col gap-2" role="radiogroup" aria-label="Lot">
          @for (l of list; track l.id) {
            <button type="button" role="radio" class="choice !flex-row !items-center" [attr.aria-checked]="lotId() === l.id" (click)="lotId.set(l.id)">
              <span class="flex-1"><b class="block">{{ l.code }}</b><span class="hint">{{ l.housingName }}</span></span><span class="tnum font-semibold">{{ l.current }}</span>
            </button>
          }
        </div>
        <div class="mt-6">
          <gg-stepper size="lg" [(value)]="qty" [min]="1" [max]="selected()?.current ?? 1" label="Nombre de morts" />
        </div>
        <gg-date-field class="mt-5" label="Date" [(value)]="date" [min]="selected()?.hatchedOn ?? null" [max]="fmt.today()" />
        <span class="label mt-4">Cause (si connue)</span>
        <gg-chips [options]="causes" [(value)]="cause" label="Cause" />
        @if (bigLoss()) { <p class="alert alert-soon mt-3">C’est beaucoup d’un coup. Pensez à signaler un problème de santé et à appeler un vétérinaire.</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!lotId() || !qty() || saving()" (click)="submit()">Noter {{ qty() }} {{ qty() > 1 ? 'morts' : 'mort' }}</button></div>
  `,
})
export class DeathPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  readonly lot = input<string>('');
  protected readonly lots = query<RearingLot[]>(() => ['rearing-lots'], () => '/rearing-lots');
  protected readonly lotId = signal<string | null>(null);
  protected readonly qty = signal(1);
  protected readonly cause = signal<string | null>(null);
  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly saving = signal(false);
  protected readonly causes: Option<string>[] = ['Écrasé', 'Faiblesse', 'Maladie', 'Prédateur', 'Chaleur', 'Inconnue'].map((c) => ({ value: c, label: c }));
  protected readonly selected = computed(() => this.lots.data()?.find((l) => l.id === this.lotId()) ?? null);
  protected readonly bigLoss = computed(() => { const l = this.selected(); return !!l && l.current > 0 && this.qty() / l.current >= 0.05 && this.qty() >= 3; });

  constructor() {
    effect(() => {
      const l = this.lots.data();
      if (l?.length && !this.lotId()) this.lotId.set(l.find((x) => x.id === this.lot())?.id ?? l[0]!.id);
    });
  }

  async submit() {
    const l = this.selected();
    if (!l) return;
    this.saving.set(true);
    try {
      const r = await this.outbox.send(`/rearing-lots/${l.id}/deaths`, { date: this.date(), quantity: this.qty(), cause: this.cause() ?? undefined }, `${this.qty()} décès ${l.code}`);
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? 'Gardé sur le téléphone, envoi au retour du réseau' : `${this.qty()} décès notés dans ${l.code}`, r.queued ? 'info' : 'ok');
      void this.router.navigate(['/lots', l.id], { replaceUrl: true });
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    } finally {
      this.saving.set(false);
    }
  }
}
