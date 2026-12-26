import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { Housing, UpdateHousingInput } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Chips, Icon, PageHeader, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';

@Component({
  selector: 'gg-housings',
  imports: [Chips, Icon, LabelPipe, PageHeader, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.housings')" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      @if (q.data(); as list) {
        <div class="card-flush">
          @for (h of list; track h.id) {
            <button type="button" class="row" [disabled]="!session.canWrite()" (click)="startEdit(h)">
              <span class="tile"><gg-icon name="house" [size]="21" /></span>
              <span class="row-main">
                <span class="row-title block">{{ h.name }}</span>
                <span class="row-sub block tnum">{{ tr('pages.housings.line', { kind: 'housing' | label: h.kind, occupied: h.occupied, capacity: h.capacity }) }}</span>
                <span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-tile-2" aria-hidden="true"><span class="block h-full rounded-full bg-brand" [style.width.%]="h.capacity ? (h.occupied / h.capacity) * 100 : 0"></span></span>
              </span>
              @if (h.inMaintenance) { <span class="badge badge-warn">{{ tr('pages.housings.maintenance') }}</span> }
              @if (session.canWrite()) { <gg-icon name="chevron" [size]="18" color="var(--color-dash)" /> }
            </button>
          } @empty { <p class="p-4 text-detail">{{ tr('pages.housings.none') }}</p> }
        </div>
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="startAdd()">{{ tr('pages.housings.add') }}</button></div> }

    <gg-sheet [(open)]="open" [title]="editing()?.name ?? tr('pages.housings.new')">
      <gg-text-field [label]="tr('common.name')" icon="house" [(value)]="name" [maxlength]="80" />
      <h3 class="label mt-4">{{ tr('common.whatFor') }}</h3>
      <gg-chips [options]="kinds" [value]="kind()" (valueChange)="kind.set($event ?? 'BROODER')" [label]="tr('pages.housings.use')" />
      <div class="card-flush mt-4"><div class="row"><span class="row-main row-title">{{ tr('pages.load.places') }}</span><gg-stepper [(value)]="capacity" [min]="editing()?.occupied || 1" [max]="100000" [label]="tr('pages.load.places')" /></div></div>
      @if (editing(); as h) {
        <button class="btn btn-outline mt-3 w-full" [disabled]="update.isPending()" (click)="toggleMaintenance(h)">{{ h.inMaintenance ? tr('common.backInService') : tr('common.toMaintenance') }}</button>
        <button class="btn btn-primary mt-3 w-full" [disabled]="!name().trim() || update.isPending()" (click)="submitEdit(h)">{{ update.isPending() ? tr('common.saving') : tr('common.save') }}</button>
        @if (h.occupied === 0) {
          @if (confirmingDelete()) {
            <p class="error-text mt-4 text-center">{{ tr('pages.housings.deleteConfirm') }}</p>
            <div class="mt-2 flex gap-2">
              <button class="btn btn-outline flex-1" (click)="confirmingDelete.set(false)">{{ tr('common.cancel') }}</button>
              <button class="btn btn-danger flex-1" [disabled]="del.isPending()" (click)="submitDelete(h)">{{ del.isPending() ? tr('pages.housings.deleting') : tr('common.confirm') }}</button>
            </div>
          } @else { <button class="btn btn-danger mt-3 w-full" (click)="confirmingDelete.set(true)">{{ tr('pages.housings.delete') }}</button> }
        } @else { <p class="hint mt-3 text-center">{{ tr('pages.housings.occupied', { count: h.occupied }) }}</p> }
      } @else {
        <button class="btn btn-primary mt-4 w-full" [disabled]="!name().trim() || save.isPending()" (click)="submit()">{{ tr('common.add') }}</button>
      }
    </gg-sheet>
  `,
})
export class HousingsPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly q = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly open = signal(false);
  protected readonly editing = signal<Housing | null>(null);
  protected readonly confirmingDelete = signal(false);
  protected readonly capacity = signal(50);
  protected readonly name = signal('');
  protected readonly kind = signal<Housing['kind']>('BROODER');
  protected readonly kinds: Option<Housing['kind']>[] = [
    { value: 'BROODER', label: tr('pages.housings.brooder') },
    { value: 'GROWER', label: tr('pages.housings.grower') },
    { value: 'BREEDERS', label: tr('common.breeders') },
    { value: 'ISOLATION', label: tr('pages.housings.isolation') },
  ];

  protected readonly save = command(
    (api, body: unknown) => api.post('/housings', body),
    { success: () => tr('pages.housings.added') },
  );

  protected readonly update = command(
    (api, { id, ...body }: UpdateHousingInput & { id: string }) => api.patch(`/housings/${id}`, body),
    { success: () => tr('pages.housings.updated') },
  );

  protected readonly del = command(
    (api, id: string) => api.delete(`/housings/${id}`),
    { success: () => tr('pages.housings.deleted') },
  );

  startAdd() {
    this.editing.set(null);
    this.name.set('');
    this.kind.set('BROODER');
    this.capacity.set(50);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  startEdit(h: Housing) {
    this.editing.set(h);
    this.name.set(h.name);
    this.kind.set(h.kind);
    this.capacity.set(h.capacity);
    this.confirmingDelete.set(false);
    this.open.set(true);
  }

  submit() {
    this.save.mutate(
      { name: this.name().trim(), kind: this.kind(), capacity: this.capacity() },
      { onSuccess: () => { this.open.set(false); this.name.set(''); } },
    );
  }

  submitEdit(h: Housing) {
    this.update.mutate(
      { id: h.id, name: this.name().trim(), kind: this.kind(), capacity: this.capacity() },
      { onSuccess: () => { this.open.set(false); } },
    );
  }

  toggleMaintenance(h: Housing) {
    this.update.mutate(
      { id: h.id, inMaintenance: !h.inMaintenance },
      { onSuccess: () => { this.open.set(false); } },
    );
  }

  submitDelete(h: Housing) {
    this.del.mutate(
      h.id,
      { onSuccess: () => { this.open.set(false); this.confirmingDelete.set(false); } },
    );
  }
}
