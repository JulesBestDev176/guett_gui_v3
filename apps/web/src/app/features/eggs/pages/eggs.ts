import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { addDays } from '@guettgui/domain';
import type { Breed, EggCollection, EggLot, EggStockSummary, LayingDay } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, StateView } from '../../../shared/ui';

@Component({
  selector: 'gg-eggs',
  imports: [RouterLink, Icon, PageHeader, ProductionNav, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Œufs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />
      @if (stock.data(); as s) {
        <section class="grid grid-cols-2 gap-3">
          <div class="kpi"><span class="kpi-value">{{ fmt.number(s.hatchable) }}</span><span class="kpi-label">Bons à couver</span></div>
          <div class="kpi"><span class="kpi-value">{{ fmt.number(s.table) }}</span><span class="kpi-label">À vendre ou manger</span></div>
        </section>
        @if (s.soon > 0) { <p class="alert alert-soon mt-3"><gg-icon name="clock" [size]="20" />{{ s.soon }} œufs bientôt trop vieux pour couver : chargez-les en priorité.</p> }
        <div class="mt-3 flex gap-2">
          @if (session.canWrite()) {
            <a routerLink="/oeufs/ponte" class="btn btn-primary !min-h-12 flex-1 !text-[16px]"><gg-icon name="plus" [size]="20" [stroke]="2.25" />Saisir la ponte</a>
            <a routerLink="/oeufs/sortie" class="btn btn-outline">Sortir</a>
          }
        </div>
      } @else { <gg-state kind="loading" /> }

      <h2 class="section-title">Ponte des 14 derniers jours</h2>
      <div class="card">
        @if (laying.data()) {
          <div class="flex h-32 items-end gap-1" role="img" [attr.aria-label]="'Ponte par jour, moyenne ' + avg() + ' œufs'">
            @for (d of days(); track d.date) {
              <div class="flex h-full flex-1 flex-col items-center justify-end">
                <div class="w-full min-h-1 rounded-t-[7px] rounded-b-[3px]" [class.bg-income]="d.isToday" [class.bg-brand-tint-2]="!d.isToday" [style.height.%]="max() ? (d.total / max()) * 100 : 0" [title]="d.total + ' œufs'"></div>
              </div>
            }
          </div>
          <div class="mt-2 flex justify-between text-[13px] text-detail"><span>{{ fmt.day(days()[0]?.date ?? '', { relative: false }) }}</span><span>Moyenne {{ avg() }} / jour</span><span>Aujourd’hui</span></div>
        }
      </div>

      <h2 class="section-title">Aujourd’hui</h2>
      @if (todayCollections.data()?.length) {
        <div class="card-flush">
          @for (c of todayCollections.data(); track c.id) {
            <div class="row">
              <span class="row-icon font-semibold">{{ c.groupCode }}</span>
              <span class="row-main"><span class="row-title block">{{ c.collected }} œufs · {{ breedName(c.breedId) }}</span>
                <span class="row-sub block">{{ c.damaged ? c.damaged + ' abîmés · ' : '' }}{{ c.fertility === 'NON_FERTILE' ? 'Sans coq : à manger' : 'Lot ' + c.lotCode }} · par {{ c.meta.createdBy.name }} à {{ fmt.time(c.meta.createdAt) }}</span></span>
            </div>
          }
        </div>
      } @else { <gg-state title="Pas encore de ponte aujourd’hui" icon="egg" /> }

      <h2 class="section-title">Lots d’œufs</h2>
      <div class="card-flush">
        @for (l of lots.data()?.slice(0, 8); track l.id) {
          <a [routerLink]="['/oeufs/lots', l.id]" class="row">
            <span class="row-main"><span class="row-title block">{{ l.code }}</span><span class="row-sub block">{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }} · {{ l.collected }} ramassés</span></span>
            <span class="badge" [class.badge-good]="l.status === 'OPEN'">{{ l.available }} en stock</span>
            <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
          </a>
        }
      </div>
    </div>
  `,
})
export class EggsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly stock = query<EggStockSummary>(() => ['eggs', 'stock'], () => '/eggs/stock');
  protected readonly laying = query<LayingDay[]>(() => ['eggs', 'laying'], () => '/eggs/laying', () => ({ days: 14 }));
  protected readonly lots = query<EggLot[]>(() => ['egg-lots'], () => '/egg-lots');
  protected readonly breeds = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly todayCollections = query<EggCollection[]>(() => ['egg-collections', 'today'], () => '/egg-collections', () => ({ date: this.fmt.today() }));

  protected readonly days = computed(() => {
    const by = new Map<string, number>();
    for (const d of this.laying.data() ?? []) by.set(d.date, (by.get(d.date) ?? 0) + d.collected);
    // Toujours 14 jours calendaires (un élevage sans race ni ramassage affiche des jours à zéro).
    const t = this.fmt.today();
    return Array.from({ length: 14 }, (_, i) => addDays(t, i - 13)).map((date) => ({ date, total: by.get(date) ?? 0, isToday: date === t }));
  });
  protected readonly max = computed(() => Math.max(0, ...this.days().map((d) => d.total)));
  protected readonly avg = computed(() => {
    const past = this.days().filter((d) => !d.isToday);
    return past.length ? Math.round(past.reduce((a, d) => a + d.total, 0) / past.length) : 0;
  });

  breedName(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
