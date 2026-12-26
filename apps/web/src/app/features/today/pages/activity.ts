import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActivityItem, Member } from '@guettgui/contracts';
import { pagedQuery, query } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Avatar, Chips, PageHeader, StateView, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-activity',
  imports: [Avatar, Chips, PageHeader, Pager, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Qui a fait quoi" />
    <div class="page">
      <gg-chips [options]="memberOptions()" [(value)]="member" label="Filtrer par associé" />
      @if (q.isPending()) { <div class="mt-4"><gg-state kind="loading" /></div> }
      @else if (q.isError()) { <div class="mt-4"><gg-state kind="error" message="Impossible de charger l’activité."><button retry class="btn btn-outline" (click)="q.refetch()">Réessayer</button></gg-state></div> }
      @else if (!q.data()?.length) { <div class="mt-4"><gg-state title="Rien à afficher" icon="activity" /></div> }
      @else {
        @for (d of days(); track d.date) {
          <h2 class="section-title">{{ fmt.day(d.date) }}</h2>
          <div class="card-flush">
            @for (a of d.items; track a.id) {
              <a [routerLink]="a.route ?? null" class="row">
                <gg-avatar [name]="a.actor.name" [size]="38" />
                <span class="row-main"><span class="row-title block">{{ a.actor.name }}</span><span class="row-sub block">{{ a.action }}</span></span>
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
  protected readonly fmt = inject(Format);
  protected readonly member = signal<string | null>('');
  private readonly members = query<Member[]>(() => ['members'], () => '/members');
  protected readonly q = pagedQuery<ActivityItem>(() => ['activity'], () => '/activity', () => ({ memberId: this.member() }));

  memberOptions(): Option<string | null>[] {
    return [{ value: '', label: 'Tous' }, ...(this.members.data() ?? []).map((m) => ({ value: m.userId, label: m.fullName }))];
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
