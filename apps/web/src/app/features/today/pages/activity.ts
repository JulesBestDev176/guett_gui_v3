import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Member } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Avatar, Chips, PageHeader, StateView, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-activity',
  imports: [Avatar, Chips, PageHeader, Pager, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.whoDidWhat')" />
    <div class="page">
      <gg-chips [options]="memberOptions()" [(value)]="member" [label]="tr('pages.activity.filter')" />
      @if (q.isPending()) { <div class="mt-4"><gg-state kind="loading" /></div> }
      @else if (q.isError()) { <div class="mt-4"><gg-state kind="error" [message]="tr('pages.activity.error')"><button retry class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button></gg-state></div> }
      @else if (!q.data()?.length) { <div class="mt-4"><gg-state [title]="tr('pages.activity.none')" icon="activity" /></div> }
      @else {
        @for (d of days(); track d.date) {
          <h2 class="section-title">{{ fmt.day(d.date) }}</h2>
          <div class="card-flush">
            @for (a of d.items; track a.id) {
              <a [routerLink]="a.route ?? null" class="row">
                <gg-avatar [name]="a.actor.name" [size]="38" />
                <span class="row-main"><span class="row-title block">{{ serverText(a.actor.name) }}</span><span class="row-sub block">{{ serverText(a.action) }}</span></span>
                <span class="tnum shrink-0 text-[14px] text-text">{{ fmt.time(a.at) }}</span>
              </a>
            }
          </div>
        }
      }
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
  `,
})
export class ActivityPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly member = signal<string | null>('');
  private readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly q = pagedQuery<ActivityItem>(() => ['activity'], () => '/activity', () => ({ memberId: this.member() }));

  memberOptions(): Option<string | null>[] {
    return [{ value: '', label: tr('pages.activity.everyone') }, ...(this.members.data() ?? []).map((m) => ({ value: m.userId, label: m.fullName }))];
  }
  /** Actions regroupées par jour local de l'élevage, dans l'ordre reçu (la plus récente d'abord). */
  protected readonly days = computed(() => {
    const out: Array<{ date: string; items: ActivityItem[] }> = [];
    for (const a of this.q.data() ?? []) {
      const date = this.fmt.dateOf(a.at);
      const last = out.at(-1);
      if (last?.date === date) last.items.push(a);
      else out.push({ date, items: [a] });
    }
    return out;
  });
}
