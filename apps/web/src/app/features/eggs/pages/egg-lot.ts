import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { EggCollection, EggLot, Meta } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, PageHeader, StateView } from '../../../shared/ui';

type LotDetail = EggLot & { collections: EggCollection[]; movements: Array<{ id: string; date: string; type: string; quantity: number; by: { name: string } }>; meta: Meta };

@Component({
  selector: 'gg-egg-lot',
  imports: [PageHeader, StateView, AuditMeta, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? 'Lot d’œufs'" />
    <div class="page">
      @if (q.data(); as l) {
        <div class="card">
          <dl class="dl">
            <dt>Période</dt><dd>{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }}</dd>
            <dt>Ramassés</dt><dd>{{ l.collected }}</dd>
            <dt>Utilisables</dt><dd>{{ l.usable }}</dd>
            <dt>En stock</dt><dd>{{ l.available }}</dd>
          </dl>
        </div>
        <h2 class="section-title">Collectes</h2>
        <div class="card-flush">
          @for (c of l.collections; track c.id) {
            <div class="row !min-h-14"><span class="row-main"><span class="row-title block">{{ fmt.day(c.date) }} · groupe {{ c.groupCode }}</span><span class="row-sub block">{{ c.collected }} ramassés{{ c.damaged ? ', ' + c.damaged + ' abîmés' : '' }} · par {{ c.meta.createdBy.name }}</span></span><span class="badge">{{ c.available }} restants</span></div>
          }
        </div>
        @if (l.movements.length) {
          <h2 class="section-title">Sorties</h2>
          <div class="card-flush">
            @for (m of l.movements; track m.id) {
              <div class="row !min-h-14"><span class="row-main"><span class="row-title block">{{ 'eggExit' | label: m.type }}</span><span class="row-sub block">{{ fmt.day(m.date) }} · par {{ m.by.name }}</span></span><span class="tnum font-semibold">−{{ m.quantity }}</span></div>
            }
          </div>
        }
        <gg-audit-meta [meta]="l.meta" verb="Ouvert" />
      } @else { <gg-state kind="loading" /> }
    </div>
  `,
})
export class EggLotPage {
  protected readonly fmt = inject(Format);
  readonly id = input.required<string>();
  protected readonly q = query<LotDetail>(() => ['egg-lot', this.id()], () => `/egg-lots/${this.id()}`);
}
