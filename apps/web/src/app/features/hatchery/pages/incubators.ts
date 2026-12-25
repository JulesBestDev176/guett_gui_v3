import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ForecastValue, Incubator, RateValue } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { query } from '../../../core/api/queries';
import { ForecastChip, Icon, PageHeader, ProductionNav, RateView, StateView } from '../../../shared/ui';
import { eventLabel, incubatorsQuery } from '../data-access/hatchery';

interface Overview {
  from: string;
  to: string;
  byBreed: Array<{ breedId: string; name: string; eggs: number; fertility: RateValue; hatch: RateValue; mortality: RateValue }>;
  capacity: { kind: 'forecast'; value: { throughputPerDay: number; usableEggsPerDay: number; eggsLostPerDay: number; placesNeeded: number; placesMissing: number; chicksPerMonth: number }; reliability: string } | null;
  expectedNextMonth: ForecastValue;
}

@Component({
  selector: 'gg-incubators',
  imports: [RouterLink, Icon, PageHeader, ProductionNav, RateView, ForecastChip, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Couveuses" backTo="/elevage" />
    <div class="page">
      <gg-production-nav />

      <!-- KPIs couveuses -->
      @if (q.data()?.length) {
        <div class="grid grid-cols-2 gap-3">
          <div class="kpi">
            <span class="kpi-label">Remplissage</span>
            <span class="kpi-value">{{ fmt.number(totalOccupied()) }}<span class="text-[14px] font-semibold text-detail"> / {{ fmt.number(totalCapacity()) }}</span></span>
            <div class="gauge mt-1" [class.gauge-soon]="totalFree() > 0 && totalFree() <= 10" [class.gauge-bad]="totalFree() === 0">
              <span [style.width.%]="totalCapacity() ? (totalOccupied() / totalCapacity()) * 100 : 0"></span>
            </div>
          </div>
          <div class="kpi">
            <span class="kpi-label">Places libres</span>
            <span class="kpi-value" [class.text-good]="totalFree() > 10" [class.text-soon]="totalFree() > 0 && totalFree() <= 10" [class.text-bad]="totalFree() === 0">{{ fmt.number(totalFree()) }}</span>
          </div>
        </div>

        @if (overview.data(); as o) {
          <div class="grid grid-cols-2 gap-3 mt-3">
            @for (b of o.byBreed; track b.breedId) {
              <div class="kpi">
                <span class="kpi-label">Fécondité{{ o.byBreed.length > 1 ? ' ' + b.name : '' }}</span>
                <span class="kpi-value"><gg-rate [rate]="b.fertility" /></span>
              </div>
              <div class="kpi">
                <span class="kpi-label">Éclosion{{ o.byBreed.length > 1 ? ' ' + b.name : '' }}</span>
                <span class="kpi-value"><gg-rate [rate]="b.hatch" /></span>
              </div>
            }
          </div>
          @if (o.expectedNextMonth) {
            <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash">
              <gg-icon name="chick" color="var(--color-text)" />
              <span class="flex min-w-0 flex-1 flex-col items-start gap-1"><span class="text-[15px] text-text">Poussins attendus ce mois</span><gg-forecast /></span>
              <b class="tnum text-[22px]">&#8776; {{ o.expectedNextMonth.value }}</b>
            </div>
          }
          @if (o.capacity; as c) {
            @if (c.value.eggsLostPerDay > 0.5) {
              <p class="alert alert-soon mt-3 items-center">
                <gg-icon name="warning" [size]="18" /><span>&#8776; {{ fmt.number(c.value.eggsLostPerDay, 0) }} œufs/jour ne trouvent pas de place en couveuse. Il faudrait {{ c.value.placesNeeded }} places en tout, soit {{ c.value.placesMissing }} de plus.</span>
              </p>
            }
          }
        }

        <h2 class="section-title">Mes couveuses</h2>
      }

      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) {
        <gg-state title="Aucune couveuse" message="Ajoutez vos couveuses dans les paramètres pour commencer." icon="incubator"><a routerLink="/parametres/couveuses" class="btn btn-outline mt-2">Ajouter une couveuse</a></gg-state>
      } @else {
        <div class="flex flex-col gap-3">
          @for (i of q.data(); track i.id) {
            <article class="card">
              <a [routerLink]="['/couveuses', i.id]" class="flex items-start gap-3">
                <div class="flex-1">
                  <h2 class="text-[18px] font-semibold">{{ i.name }}</h2>
                  <p class="mt-0.5 flex items-center gap-1.5 text-[14px] text-text"><gg-icon [name]="i.type === 'MANUAL' ? 'hand' : 'bolt'" [size]="16" />{{ i.type === 'MANUAL' ? 'Manuelle' : 'Automatique' }}@if (i.status !== 'ACTIVE') { · <span class="text-soon">en maintenance</span> }</p>
                </div>
                <p class="text-right"><span class="tnum text-[22px] font-semibold">{{ i.free }}</span> <span class="text-[15px] text-text">&ngsp;libres / {{ i.capacity }}</span></p>
              </a>
              <div class="gauge mt-3" [class.gauge-soon]="i.free > 0 && i.free <= 5" [class.gauge-bad]="i.free === 0" role="meter" [attr.aria-valuenow]="i.occupied" aria-valuemin="0" [attr.aria-valuemax]="i.capacity" [attr.aria-label]="i.occupied + ' œufs sur ' + i.capacity">
                <span [style.width.%]="(i.occupied / i.capacity) * 100"></span>
              </div>

              @if (i.turningToday.length) {
                <div class="mt-4 flex items-center gap-2">
                  <span class="mr-1 text-[14px] text-text">Retourner</span>
                  @for (t of i.turningToday; track t.time) {
                    @if (t.done) {
                      <span class="flex size-11 flex-col items-center justify-center rounded-full bg-good-tint text-good" [title]="'Fait par ' + t.doneBy?.name"><gg-icon name="check" [size]="16" [stroke]="2.5" /><span class="text-[10px] font-semibold leading-none">{{ t.time.slice(0, 2) }}h</span></span>
                    } @else {
                      <button type="button" class="flex size-11 items-center justify-center rounded-full border-[1.5px] border-dashed border-dash text-[13px] font-semibold text-ink-2 disabled:opacity-50" [disabled]="!session.canWrite()"
                        [attr.aria-label]="'Marquer le retournement de ' + t.time + ' comme fait'" (click)="turn(i, t.time)">{{ t.time.slice(0, 2) }}h</button>
                    }
                  }
                </div>
              }

              <div class="mt-4 flex items-center gap-3 border-t border-line pt-3">
                @if (i.nextEvent; as e) {
                  <a [routerLink]="['/chargements', e.batchId]" class="flex flex-1 items-center gap-2 text-[15px]" [class.text-soon]="e.isToday" [class.text-bad]="e.isLate" [class.font-semibold]="e.isToday || e.isLate">
                    <gg-icon [name]="e.kind === 'CANDLING' ? 'candle' : e.kind === 'HATCH' ? 'eggCracked' : e.kind === 'TRANSFER' ? 'chick' : 'flag'" [size]="20" />
                    {{ label(e.kind) }} n{{ '\u00b0' }} {{ e.batchNumber }} · {{ e.isLate ? 'En retard' : fmt.day(e.date) }}
                  </a>
                } @else { <span class="flex-1 text-[15px] text-detail">Vide</span> }
                @if (session.canWrite() && i.status === 'ACTIVE' && i.free > 0) {
                  <a [routerLink]="['/couveuses', i.id, 'charger']" class="btn btn-outline !min-h-11">Charger</a>
                }
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
})
export class IncubatorsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  protected readonly q = incubatorsQuery();
  protected readonly label = eventLabel;

  protected readonly overview = query<Overview>(
    () => ['reports', 'overview-hatchery'],
    () => '/reports/overview',
    () => ({ from: '0001-01-01', to: this.fmt.today() }),
  );

  protected readonly totalCapacity = computed(() => (this.q.data() ?? []).reduce((a, i) => a + i.capacity, 0));
  protected readonly totalOccupied = computed(() => (this.q.data() ?? []).reduce((a, i) => a + i.occupied, 0));
  protected readonly totalFree = computed(() => this.totalCapacity() - this.totalOccupied());

  async turn(i: Incubator, time: string) {
    try {
      const r = await this.outbox.send(`/incubators/${i.id}/turnings`, { date: this.fmt.today(), time }, `Retournement ${i.name} ${time}`);
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? 'Retournement garde, envoi au retour du reseau' : `Retournement de ${time} note`, r.queued ? 'info' : 'ok');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    }
  }
}
