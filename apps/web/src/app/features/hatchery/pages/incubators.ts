import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Incubator } from '@guettgui/contracts';
import { ApiError } from '../../../core/api/api';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { Icon, PageHeader, ProductionNav, StateView } from '../../../shared/ui';
import { eventLabel, incubatorsQuery } from '../data-access/hatchery';

/** Maquette « Couveuses » : places libres, jauge, retournements du jour, prochain évènement. */
@Component({
  selector: 'gg-incubators',
  imports: [RouterLink, Icon, PageHeader, ProductionNav, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Couveuses" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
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
                <p class="text-right"><span class="tnum text-[22px] font-semibold">{{ i.free }}</span> <span class="text-[15px] text-text">libres / {{ i.capacity }}</span></p>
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
                    {{ label(e.kind) }} n° {{ e.batchNumber }} · {{ e.isLate ? 'En retard' : fmt.day(e.date) }}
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

  async turn(i: Incubator, time: string) {
    try {
      const r = await this.outbox.send(`/incubators/${i.id}/turnings`, { date: this.fmt.today(), time }, `Retournement ${i.name} ${time}`);
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? 'Retournement gardé, envoi au retour du réseau' : `Retournement de ${time} noté`, r.queued ? 'info' : 'ok');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    }
  }
}
