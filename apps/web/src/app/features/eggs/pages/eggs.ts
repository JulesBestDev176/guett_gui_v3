import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EggCollection, EggLot, EggStockSummary } from '@guettgui/contracts';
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

      <!-- Stock actuel -->
      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (stock.data(); as s) {
        <section class="grid grid-cols-2 gap-3">
          <div class="kpi"><span class="kpi-value">{{ fmt.number(s.hatchable) }}</span><span class="kpi-label">Bons à couver</span></div>
          <div class="kpi"><span class="kpi-value">{{ fmt.number(s.table) }}</span><span class="kpi-label">À vendre / manger</span></div>
        </section>
        @if (s.soon > 0) {
          <p class="alert alert-soon mt-3">
            <gg-icon name="clock" [size]="20" />{{ s.soon }} œufs bientôt trop vieux pour couver — chargez-les en priorité.
          </p>
        }
        @if (s.expired > 0) {
          <p class="alert alert-bad mt-2">
            <gg-icon name="warning" [size]="20" />{{ s.expired }} œufs périmés pour la couvaison — à sortir ou consommer.
          </p>
        }
      }

      <!-- Actions -->
      @if (session.canWrite()) {
        <div class="mt-3 flex gap-2">
          <a routerLink="/oeufs/ponte" class="btn btn-primary !min-h-12 flex-1 !text-[16px]">
            <gg-icon name="plus" [size]="20" [stroke]="2.25" />Saisir la ponte
          </a>
          <a routerLink="/oeufs/sortie" class="btn btn-outline">Sortir</a>
        </div>
      }

      <!-- Ramassages du jour -->
      <h2 class="section-title">Aujourd'hui</h2>
      @if (todayCollections.isPending()) {
        <gg-state kind="loading" />
      } @else if (todayCollections.data()?.length) {
        <div class="card-flush">
          @for (c of todayCollections.data(); track c.id) {
            <div class="row">
              <span class="row-icon text-[13px] font-semibold">{{ c.poolCode }}</span>
              <span class="row-main">
                <span class="row-title block">{{ c.collected }} œufs</span>
                <span class="row-sub block">
                  {{ c.fertility === 'NON_FERTILE' ? 'Sans coq — à manger' : 'Lot ' + c.lotCode }}
                  @if (c.damaged > 0) {&nbsp;· {{ c.damaged }} abîmés}
                </span>
              </span>
              <span class="text-[12px] text-detail">{{ fmt.time(c.meta.createdAt) }}</span>
            </div>
          }
        </div>
      } @else {
        <gg-state title="Pas encore de ponte aujourd'hui" icon="egg" />
      }

      <!-- Lots d'œufs -->
      <h2 class="section-title">Lots d'œufs</h2>
      @if (lots.isPending()) {
        <gg-state kind="loading" />
      } @else if (lots.data()?.length) {
        <div class="card-flush">
          @for (l of lots.data()!.slice(0, page()); track l.id) {
            <a [routerLink]="['/oeufs/lots', l.id]" class="row">
              <span class="row-main">
                <span class="row-title block">{{ l.code }}</span>
                <span class="row-sub block">{{ fmt.day(l.startDate, { relative: false }) }} – {{ fmt.day(l.endDate, { relative: false }) }} · {{ l.collected }} ramassés</span>
              </span>
              @if (l.available > 0) {
                <span class="badge" [class.badge-good]="l.hatchable > 0" [class.badge-bad]="l.hatchable === 0">{{ l.available }} en stock</span>
              } @else {
                <span class="text-[12px] text-detail">épuisé</span>
              }
              <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
            </a>
          }
          @if ((lots.data()?.length ?? 0) > page()) {
            <button class="row justify-center text-[14px] text-brand font-medium" (click)="page.update(p => p + 10)">
              Voir plus
            </button>
          }
        </div>
      } @else {
        <gg-state title="Aucun lot" icon="egg" />
      }
    </div>
  `,
})
export class EggsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly page = signal(10);
  protected readonly stock = query<EggStockSummary>(() => ['eggs', 'stock'], () => '/eggs/stock');
  protected readonly lots = query<EggLot[]>(() => ['egg-lots'], () => '/egg-lots');
  protected readonly todayCollections = query<EggCollection[]>(
    () => ['egg-collections', 'today'],
    () => '/egg-collections',
    () => ({ date: this.fmt.today() }),
  );
}
