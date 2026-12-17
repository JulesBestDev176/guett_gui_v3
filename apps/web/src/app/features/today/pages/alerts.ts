import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Alert } from '@guettgui/contracts';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Session } from '../../../core/auth/session';
import { Icon, PageHeader, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-alerts',
  imports: [Pager, RouterLink, Icon, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Alertes" />
    <div class="page">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (q.isError() && !q.data()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="q.refetch()">Réessayer</button>
        </gg-state>
      }
      @else if (!q.data()?.length) { <gg-state title="Aucune alerte" message="Les œufs qui vont périmer, les stocks bas et les signes de maladie s’afficheront ici." icon="bell" /> }
      @else {
        <div class="flex flex-col gap-3">
          @for (a of q.data(); track a.id) {
            <div class="card">
              <a [routerLink]="a.route" class="flex items-start gap-3">
                <gg-icon name="warning" [color]="a.severity === 'CRITICAL' ? 'var(--color-bad)' : a.severity === 'WARNING' ? 'var(--color-soon)' : 'var(--color-text)'" />
                <span class="flex-1 font-medium">{{ a.title }}</span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
              @if (session.canWrite()) {
                <div class="mt-3 flex gap-2">
                  <button class="btn btn-outline flex-1" (click)="done.mutate(a.id)">Traité</button>
                  <button class="btn btn-outline flex-1" (click)="snooze.mutate(a.id)">Demain</button>
                </div>
              }
            </div>
          }
        </div>
      }
      <h2 class="section-title">Historique des alertes</h2>
      @if (history.isPending()) {
        <gg-state kind="loading" />
      } @else if (history.isError()) {
        <gg-state kind="error" [message]="history.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="history.refetch()">Réessayer</button>
        </gg-state>
      } @else {
        <div class="card-flush">
          @for (item of history.data() ?? []; track item.id) {
            <div class="row">
              <span class="row-main"><span class="row-title block">{{ item.actor.name }} {{ item.action }}</span><span class="row-sub">{{ fmt.when(item.at) }}</span></span>
            </div>
          } @empty { <p class="p-4 text-detail">Aucune alerte traitée ou reportée.</p> }
        </div>
      }
      <gg-pager [page]="history.page" [hasNext]="history.hasNext()" [busy]="history.isPending()" />
    </div>
  `,
})
export class AlertsPage {
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly history = pagedQuery<ActivityItem>(() => ['alerts', 'history'], () => '/activity', () => ({ kind: 'alerts' }));
  protected readonly q = query<Alert[]>(() => ['alerts'], () => '/alerts');
  protected readonly done = command((api, id: string) => api.post(`/alerts/${encodeURIComponent(id)}/done`), { success: () => 'Alerte traitée' });
  protected readonly snooze = command((api, id: string) => api.post(`/alerts/${encodeURIComponent(id)}/snooze`), { success: () => 'Reportée à demain' });
}
