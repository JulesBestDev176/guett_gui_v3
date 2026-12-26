import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { StockItem } from '@guettgui/contracts';
import { command, pagedQuery } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, injectOptions, tr } from '../../../core/i18n/i18n';
import { Art, Icon, PageHeader, SelectField, Sheet, StateView, TextField } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';

@Component({
  selector: 'gg-stocks',
  imports: [Art, Icon, LabelPipe, PageHeader, Pager, RouterLink, SelectField, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.stocks')" />
    <div class="page">
      @if (q.isPending()) { <gg-state kind="loading" /> }
      @else if (!q.data()?.length) { <gg-state [title]="tr('pages.stocks.none')" [message]="tr('pages.stocks.noneHint')" icon="box" /> }
      @else {
        <div class="card-flush">
          @for (s of q.data(); track s.id) {
            <a [routerLink]="['/stocks', s.id]" class="row">
              <span class="tile">@if (s.kind === 'FEED') { <gg-art name="feed" [size]="30" /> } @else { <gg-icon [name]="s.kind === 'VACCINE' || s.kind === 'MEDICINE' ? 'syringe' : 'box'" [size]="21" /> }</span>
              <span class="row-main">
                <span class="row-title block">{{ s.name }}</span>
                <span class="row-sub block">{{ (s.openQty ?? s.openCount) > 0 ? tr('pages.stocks.inUse', { openCount: fmt.number(s.openQty ?? s.openCount, 3), unit: (((s.openQty ?? s.openCount) < 2 ? 'unitOne' : 'unit') | label: s.unit) }) : tr('common.noneInUse') }}</span>
              </span>
              @if (s.pendingCount > 0) { <span class="badge">{{ tr('pages.stocks.inReserve', { pendingCount: s.pendingCount }) }}</span> }
              <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
            </a>
          }
        </div>
      }
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="adding.set(true)">{{ tr('pages.stocks.follow') }}</button></div> }
    <gg-sheet [(open)]="adding" [title]="tr('pages.stocks.newItem')">
      <gg-text-field [label]="tr('common.name')" icon="edit" [hint]="tr('pages.stocks.nameExample')" [(value)]="name" [maxlength]="120" />
      <gg-select-field class="mt-3" [label]="tr('common.kind')" icon="tag" [options]="kinds" [(value)]="kind" />
      <gg-select-field class="mt-3" [label]="tr('common.countedIn')" icon="scale" [options]="units" [(value)]="unit" />
      <button class="btn btn-primary mt-5" [disabled]="!name().trim() || save.isPending()" (click)="create()">{{ save.isPending() ? tr('common.adding') : tr('common.add') }}</button>
    </gg-sheet>
  `,
})
export class StocksPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly options = injectOptions();
  protected readonly q = pagedQuery<StockItem>(() => ['stock-items'], () => '/stock-items');
  protected readonly adding = signal(false);
  protected readonly name = signal('');
  protected readonly kind = signal<string>('FEED');
  protected readonly unit = signal<string>('BAG');
  protected readonly kinds = this.options('stockKind', ['FEED', 'VITAMIN', 'MEDICINE', 'VACCINE', 'LITTER', 'OTHER']);
  protected readonly units = this.options('unit', ['BAG', 'KG', 'G', 'L', 'ML', 'UNIT', 'DOSE']);
  protected readonly save = command((api, body: unknown) => api.post('/stock-items', body), { success: () => tr('pages.stocks.done') });

  create() {
    this.save.mutate({ name: this.name().trim(), kind: this.kind(), unit: this.unit() }, { onSuccess: () => { this.adding.set(false); this.name.set(''); } });
  }
}
