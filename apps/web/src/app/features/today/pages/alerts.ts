import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Alert } from '@guettgui/contracts';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Session } from '../../../core/auth/session';
import { Avatar, Icon, PageHeader, StateView } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-alerts',
  imports: [Avatar, Icon, PageHeader, Pager, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.alerts.alerts')" />
    <div class="page">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (q.isError() && !q.data()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button>
        </gg-state>
      }
      @else if (!q.data()?.length) { <gg-state [title]="tr('pages.alerts.none')" [message]="tr('pages.alerts.noneHint')" icon="bell" /> }
      @else {
        <div class="flex flex-col gap-3">
          @for (a of q.data(); track a.id) {
            <div class="card !p-3">
              <a [routerLink]="a.route" class="flex items-center gap-3">
                <span class="tile shrink-0" [class]="a.severity === 'CRITICAL' ? '!bg-now !text-now-ink' : a.severity === 'WARNING' ? '!bg-bad-tint !text-bad' : ''"><gg-icon name="warning" [size]="21" /></span>
                <span class="flex-1 text-[15.5px] font-semibold leading-snug">{{ serverText(a.title) }}</span>
                <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
              </a>
              @if (session.canWrite()) {
                <div class="mt-3 flex gap-2">
                  <button class="btn btn-soft flex-1" (click)="done.mutate(a.id)">{{ tr('pages.alerts.done') }}</button>
                  <button class="btn btn-outline flex-1" (click)="snooze.mutate(a.id)">{{ tr('common.tomorrow') }}</button>
                </div>
              }
            </div>
          }
        </div>
      }
      <h2 class="section-title">{{ tr('common.history') }}</h2>
      @if (history.isPending()) {
        <gg-state kind="loading" />
      } @else if (history.isError()) {
        <gg-state kind="error" [message]="history.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="history.refetch()">{{ tr('common.retry') }}</button>
        </gg-state>
      } @else {
        <div class="card-flush">
          @for (item of history.data() ?? []; track item.id) {
            <div class="row">
              <gg-avatar [name]="item.actor.name" [size]="38" />
              <span class="row-main"><span class="row-title block">{{ item.actor.name }} {{ item.action }}</span><span class="row-sub">{{ fmt.when(item.at) }}</span></span>
            </div>
          } @empty { <p class="p-4 text-detail">{{ tr('pages.alerts.noHistory') }}</p> }
        </div>
      }
      <gg-pager [page]="history.page" [hasNext]="history.hasNext()" [busy]="history.isPending()" />
    </div>
  `,
})
export class AlertsPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly session = inject(Session);
  protected readonly fmt = inject(Format);
  protected readonly history = pagedQuery<ActivityItem>(() => ['alerts', 'history'], () => '/activity', () => ({ kind: 'alerts' }));
  protected readonly q = query<Alert[]>(() => ['alerts'], () => '/alerts');
  protected readonly done = command((api, id: string) => api.post(`/alerts/${encodeURIComponent(id)}/done`), { success: () => tr('pages.alerts.handled') });
  protected readonly snooze = command((api, id: string) => api.post(`/alerts/${encodeURIComponent(id)}/snooze`), { success: () => tr('pages.alerts.snoozed') });
}
