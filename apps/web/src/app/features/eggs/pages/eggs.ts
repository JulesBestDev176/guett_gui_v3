import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EggCollection, EggLot, EggStockSummary } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, ProductionNav, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-eggs',
  imports: [Pager, RouterLink, Icon, PageHeader, ProductionNav, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Œufs" kicker="Production" [main]="true" />
    <div class="page">
      <gg-production-nav />

      <!-- Stock actuel -->
      @if (stock.isPending()) {
        <gg-state kind="loading" />
      } @else if (stock.data(); as s) {
        <section class="hero mt-1">
          <p class="hero-label">Stock total</p>
          <p class="hero-value mt-1">{{ fmt.number(s.total) }} <span class="text-[15px] font-semibold text-detail">œufs</span></p>
          <div class="mt-4 grid grid-cols-2 gap-3 border-t border-brand-line pt-3">
            <div>
              <p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-good"></span>Couvables</p>
              <p class="font-display tnum text-[20px] font-bold">{{ fmt.number(s.hatchable) }}</p>
            </div>
            <div class="border-l border-brand-line pl-3">
              <p class="flex items-center gap-1.5 text-[13px] text-detail"><span class="size-2 rounded-full bg-soon"></span>Table / vente</p>
              <p class="font-display tnum text-[20px] font-bold">{{ fmt.number(s.table) }}</p>
            </div>
          </div>
        </section>
        @if (s.soon > 0) {
          <p class="alert alert-soon mt-3 items-center">
            <gg-icon name="clock" [size]="20" /><span>{{ s.soon }} œufs bientôt trop vieux pour couver — chargez-les en priorité.</span>
          </p>
        }
        @if (s.expired > 0) {
          <p class="alert alert-bad mt-2 items-center">
            <gg-icon name="warning" [size]="20" /><span>{{ s.expired }} œufs périmés pour la couvaison — à sortir ou consommer.</span>
          </p>
        }
      }

      <!-- Actions -->
      @if (session.canWrite()) {
        <div class="mt-4 flex gap-2">
          <a routerLink="/oeufs/ponte" class="btn btn-primary !min-h-12 flex-1 !text-[16px]">
            <gg-icon name="plus" [size]="20" [stroke]="2.25" />Saisir la ponte
          </a>
          <a routerLink="/oeufs/sortie" class="btn btn-outline !min-h-12">Sortir</a>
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
          @for (l of lots.data(); track l.id) {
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
        </div>
      } @else {
        <gg-state title="Aucun lot" icon="egg" />
      }
      <gg-pager [page]="lots.page" [hasNext]="lots.hasNext()" [busy]="lots.isPending()" />
    </div>
  `,
})
export class EggsPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly stock = query<EggStockSummary>(() => ['eggs', 'stock'], () => '/eggs/stock');
  protected readonly lots = pagedQuery<EggLot>(() => ['egg-lots'], () => '/egg-lots');
  protected readonly todayCollections = query<EggCollection[]>(
    () => ['egg-collections', 'today'],
    () => '/egg-collections',
    () => ({ date: this.fmt.today() }),
  );
}
