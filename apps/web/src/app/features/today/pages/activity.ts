import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Member } from '@guettgui/contracts';
import { query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Avatar, Chips, PageHeader, StateView, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-activity',
  imports: [RouterLink, Avatar, Chips, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Activité" />
    <div class="page">
      <div class="-mx-4 mb-4 overflow-x-auto px-4 pb-1"><gg-chips [options]="memberOptions()" [(value)]="member" label="Filtrer par associé" /></div>
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) { <gg-state title="Rien à afficher" icon="activity" /> }
      @else {
        <div class="card-flush">
          @for (a of q.data(); track a.id; let i = $index) {
            @if (i === 0 || day(a.at) !== day(q.data()![i - 1]!.at)) {
              <p class="bg-tile-2 px-4 py-2 text-[13px] font-semibold uppercase tracking-wide text-detail">{{ fmt.day(day(a.at)) }}</p>
            }
            <a [routerLink]="a.route ?? null" class="row !min-h-14">
              <gg-avatar [name]="a.actor.name" />
              <span class="row-main text-[15px]"><b class="font-medium">{{ a.actor.name }}</b> {{ a.action }}</span>
              <span class="tnum text-[14px] text-detail">{{ fmt.time(a.at) }}</span>
            </a>
          }
        </div>
      }
    </div>
  `,
})
export class ActivityPage {
  protected readonly fmt = inject(Format);
  protected readonly member = signal<string | null>('');
  private readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly q = query<ActivityItem[]>(() => ['activity', this.member()], () => '/activity', () => ({ memberId: this.member(), limit: 200 }));

  memberOptions(): Option<string | null>[] {
    return [{ value: '', label: 'Tous' }, ...(this.members.data() ?? []).map((m) => ({ value: m.userId, label: m.fullName.split(' ')[0] ?? m.fullName }))];
  }
  day(iso: string) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.fmt.timezone() }).format(new Date(iso));
  }
}
