import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { IncubationBatch, Incubator } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';
import { breedsQuery } from '../data-access/hatchery';

@Component({
  selector: 'gg-incubator',
  imports: [RouterLink, Icon, PageHeader, StateView, AuditMeta, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Couveuse'" backTo="/couveuses" />
    <div class="page">
      @if (q.data(); as i) {
        <div class="card">
          <p class="text-[15px] text-text">{{ i.type === 'MANUAL' ? 'Manuelle · ' + i.turnsPerDay + ' retournements par jour' : 'Automatique' }}</p>
          <p class="mt-2"><span class="tnum text-[28px] font-semibold">{{ i.free }}</span> <span class="text-text">places libres sur {{ i.capacity }}</span></p>
          <div class="gauge mt-3"><span [style.width.%]="(i.occupied / i.capacity) * 100"></span></div>
          @if (session.canWrite() && i.free > 0 && i.status === 'ACTIVE') { <a [routerLink]="['/couveuses', i.id, 'charger']" class="btn btn-primary mt-4">Charger des œufs</a> }
        </div>
        <h2 class="section-title">Chargements</h2>
        @if (i.batches.length) {
          <div class="card-flush">
            @for (b of i.batches; track b.id) {
              <a [routerLink]="['/chargements', b.id]" class="row">
                <span class="row-icon font-semibold">{{ b.number }}</span>
                <span class="row-main"><span class="row-title block">{{ breed(b.breedId) }} · {{ b.loaded }} œufs</span><span class="row-sub block">Chargé {{ fmt.day(b.calendar.loadedOn) }}{{ b.status !== 'CLOSED' ? ' · jour ' + b.day : '' }}</span></span>
                <span class="badge" [class.badge-good]="b.status !== 'CLOSED'">{{ 'batch' | label: b.status }}</span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
        } @else { <gg-state title="Aucun chargement" icon="incubator" /> }
        <gg-audit-meta [meta]="i.meta" verb="Ajoutée" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class IncubatorPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<Incubator & { batches: IncubationBatch[] }>(() => ['incubator', this.id()], () => `/incubators/${this.id()}`);
  private readonly breeds = breedsQuery();
  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
