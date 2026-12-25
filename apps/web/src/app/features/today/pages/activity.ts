import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Member } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Avatar, Segmented, PageHeader, StateView, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-activity',
  imports: [Pager, RouterLink, Avatar, Segmented, PageHeader, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Qui a fait quoi" />
    <div class="page">
      <div class="mb-4"><gg-segmented [options]="memberOptions()" [(value)]="member" label="Filtrer par associé" [scrollable]="true" /></div>
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (q.isError()) { <gg-state kind="error" message="Impossible de charger l’activité."><button retry class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state> }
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
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
  `,
})
export class ActivityPage {
  protected readonly fmt = inject(Format);
  protected readonly member = signal<string | null>('');
  private readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly q = pagedQuery<ActivityItem>(() => ['activity'], () => '/activity', () => ({ memberId: this.member() }));

  memberOptions(): Option<string | null>[] {
    return [{ value: '', label: 'Tous' }, ...(this.members.data() ?? []).map((m) => ({ value: m.userId, label: m.fullName }))];
  }
  day(iso: string) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.fmt.timezone() }).format(new Date(iso));
  }
}
