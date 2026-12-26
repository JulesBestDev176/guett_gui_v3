import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { Incubator } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Art, Chips, Icon, PageHeader, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-incubator-settings',
  imports: [Art, Chips, Icon, PageHeader, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.incubators')" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (i of list; track i.id) {
            <button type="button" class="row" [disabled]="!session.canWrite()" (click)="edit(i)">
              <span class="tile"><gg-art name="incubator" [size]="30" /></span>
              <span class="row-main"><span class="row-title block">{{ i.name }}</span><span class="row-sub block">{{ tr('pages.incubators.line', { capacity: i.capacity, turnsPerDay: i.type === 'MANUAL' ? tr('pages.incubators.turns', { turnsPerDay: i.turnsPerDay }) : tr('pages.incubators.automaticWord') }) }}</span></span>
              @if (i.status !== 'ACTIVE') { <span class="badge badge-warn">{{ tr('common.maintenance') }}</span> }
              @if (session.canWrite()) { <gg-icon name="chevron" [size]="18" color="var(--color-dash)" /> }
            </button>
          } @empty { <p class="p-4 text-detail">{{ tr('pages.incubators.none') }}</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="edit(null)">{{ tr('pages.incubators.addOne') }}</button></div> }
    <gg-sheet [(open)]="open" [title]="editing()?.name ?? tr('pages.incubators.new')">
      <gg-text-field [label]="tr('common.name')" icon="incubator" [(value)]="name" [maxlength]="80" />
      <h3 class="label mt-4">{{ tr('common.kind') }}</h3>
      <gg-chips [options]="types" [(value)]="type" [label]="tr('common.kind')" />
      <div class="card-flush mt-4">
        <div class="row"><span class="row-main row-title">{{ tr('pages.load.places') }}</span><gg-stepper [(value)]="capacity" [min]="1" [max]="10000" [label]="tr('pages.load.places')" /></div>
        @if (type() === 'MANUAL') { <div class="row"><span class="row-main row-title">{{ tr('pages.incubators.turnsPerDay') }}</span><gg-stepper [(value)]="turns" [min]="1" [max]="12" [label]="tr('pages.incubators.turnsPerDay')" /></div> }
      </div>
      @if (editing(); as e) { <button class="btn btn-outline mt-3 w-full" (click)="toggleStatus(e)">{{ e.status === 'ACTIVE' ? tr('common.toMaintenance') : tr('common.backInService') }}</button> }
      <button class="btn btn-primary mt-4" [disabled]="!name().trim() || save.isPending()" (click)="submit()">{{ tr('common.save') }}</button>
    </gg-sheet>
  `,
})
export class IncubatorSettingsPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly q = query<Incubator[]>(() => ['incubators'], () => '/incubators');
  protected readonly open = signal(false);
  protected readonly editing = signal<Incubator | null>(null);
  protected readonly type = signal<'AUTOMATIC' | 'MANUAL' | null>('AUTOMATIC');
  protected readonly capacity = signal(56);
  protected readonly turns = signal(3);
  protected readonly name = signal('');
  protected readonly types: Option<'AUTOMATIC' | 'MANUAL' | null>[] = [{ value: 'AUTOMATIC', label: tr('common.automatic') }, { value: 'MANUAL', label: tr('pages.incubators.byHand') }];
  protected readonly save = command((api, x: { id: string | null; body: object; version?: number }) => (x.id ? api.patch(`/incubators/${x.id}`, x.body, x.version) : api.post('/incubators', x.body)), { success: () => tr('pages.incubators.done') });
  private readonly status = command((api, x: { id: string; status: string }) => api.post(`/incubators/${x.id}/status`, { status: x.status }), { success: () => tr('pages.incubators.stateChanged') });

  edit(i: Incubator | null) {
    this.editing.set(i);
    this.name.set(i?.name ?? '');
    this.type.set(i?.type ?? 'AUTOMATIC');
    this.capacity.set(i?.capacity ?? 56);
    this.turns.set(i?.turnsPerDay || 3);
    this.open.set(true);
  }
  submit() {
    const i = this.editing();
    this.save.mutate({ id: i?.id ?? null, body: { name: this.name().trim(), type: this.type(), capacity: this.capacity(), turnsPerDay: this.type() === 'MANUAL' ? this.turns() : 0 }, version: i?.meta.version }, { onSuccess: () => this.open.set(false) });
  }
  toggleStatus(i: Incubator) {
    this.status.mutate({ id: i.id, status: i.status === 'ACTIVE' ? 'MAINTENANCE' : 'ACTIVE' }, { onSuccess: () => this.open.set(false) });
  }
}
