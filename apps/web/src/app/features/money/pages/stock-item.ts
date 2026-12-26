import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { StockItem } from '@guettgui/contracts';
import { CONTINUOUS_UNITS } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, DateField, Icon, PageHeader, Sheet, StateView, Stepper, TextField } from '../../../shared/ui';

@Component({
  selector: 'gg-stock-item',
  imports: [Art, AuditMeta, DateField, Icon, LabelPipe, PageHeader, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? tr('common.item')" />
    <div class="page" [class.!pb-40]="canClose()">
      @if (q.data(); as s) {
        <section class="hero">
          @if (s.kind === 'FEED') { <gg-art name="feed" [size]="76" class="hero-art" /> }
          <p class="hero-value">{{ fmt.number(isContinuous(s) ? (s.openQty ?? 0) : s.openCount, 3) }} <small>{{ ((isContinuous(s) ? (s.openQty ?? 0) : s.openCount) < 2 ? 'unitOne' : 'unit') | label: s.unit }}</small></p>
          <p class="hero-sub">{{ openUnit() ? tr('pages.stockItem.openSince', { startedOn: daysSince(openUnit()!.startedOn!) }) : tr('pages.stockItem.noneOpen') }}</p>
        </section>

        @if (session.canWrite()) {
          <div class="actions">
            <button type="button" class="action" (click)="openAdd()"><span class="tile"><gg-icon name="plus" [size]="21" /></span>{{ tr('common.add') }}</button>
            @if (!isContinuous(s) && s.pendingCount > 0 && s.openCount === 0) {
              <button type="button" class="action" (click)="openStart()"><span class="tile"><gg-icon name="box" [size]="21" /></span>{{ tr('pages.stockItem.openNext') }}</button>
            }
          </div>
        }
        <dl class="facts">
          @if (!isContinuous(s)) { <div><dt>{{ tr('pages.stockItem.inReserve') }}</dt><dd>{{ s.pendingCount }} {{ (s.pendingCount < 2 ? 'unitOne' : 'unit') | label: s.unit }}</dd></div> }
          <div><dt>{{ tr('common.kind') }}</dt><dd>{{ 'stockKind' | label: s.kind }}</dd></div>
        </dl>

        @if (s.units.length) {
          <h2 class="section-title">{{ tr('common.history') }}</h2>
          <div class="card-flush">
            @for (u of visibleUnits(); track u.id) {
              <div class="row">
                <span class="tile"><gg-icon [name]="u.status === 'CLOSED' ? 'check' : u.status === 'OPEN' ? 'box' : 'clock'" [size]="20" /></span>
                <span class="row-main">
                  <span class="row-title block">@if (u.qty !== null) {{{ fmt.number(u.qty, 3) }} {{ (u.qty < 2 ? 'unitOne' : 'unit') | label: s.unit }}. }{{ u.startedOn ? tr('pages.stockItem.openedOnDate', { date: fmt.day(u.startedOn, { relative: false }) }) : tr('pages.stockItem.addedOnDate', { date: fmt.day(u.addedOn, { relative: false }) }) }}</span>
                  <span class="row-sub block">
                    @if (u.status === 'CLOSED') { {{ tr('pages.stockItem.finishedLine', { date: fmt.day(u.closedOn!, { relative: false }), durationDays: u.durationDays, unit: u.consumed !== null ? tr('pages.stockItem.consumedPart', { consumed: fmt.number(u.consumed, 3), unit: ('unit' | label: s.unit) }) : '' }) }} }
                    @else if (u.status === 'OPEN') { {{ tr('pages.stockItem.sinceDays', { startedOn: daysSince(u.startedOn!) }) }} }
                    @else { {{ tr('pages.stockItem.notOpened') }} }
                  </span>
                </span>
                @if (u.status === 'OPEN') { <span class="badge badge-warn">{{ tr('common.ongoing') }}</span> }
                @else if (u.status === 'PENDING') { <span class="badge">{{ tr('pages.stockItem.reserve') }}</span> }
              </div>
            }
          </div>
          @if (s.units.length > histPage) {
            <button class="btn btn-outline mt-3 w-full" (click)="showAllHist.set(!showAllHist())">{{ showAllHist() ? tr('pages.stockItem.less') : tr('pages.stockItem.others', { histPage: (s.units.length - histPage) }) }}</button>
          }
        }
        <gg-audit-meta [meta]="s.meta" [verb]="tr('common.added')" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (canClose()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="openClose()">{{ tr('pages.stockItem.finish') }}</button></div> }

    <gg-sheet [(open)]="sheetAdd" [title]="tr('pages.stockItem.addToStock')">
      @if (q.data(); as s) {
        @if (isContinuous(s)) { <gg-text-field [label]="tr('common.quantity')" icon="plus" inputmode="decimal" [unit]="'unit' | label: s.unit" [(value)]="addQty" /> }
        @else { <gg-stepper size="lg" [(value)]="addCount" [min]="1" [max]="10000" [label]="'unit' | label: s.unit" /> }
        <gg-date-field class="mt-4" [label]="tr('common.receivedOn')" [(value)]="addDate" [max]="fmt.today()" />
        <button class="btn btn-primary mt-4" [disabled]="!addDate() || (isContinuous(s) && !addQtyValue()) || cmdAdd.isPending()" (click)="doAdd(s)">{{ cmdAdd.isPending() ? tr('common.saving') : tr('common.add') }}</button>
      }
    </gg-sheet>

    <gg-sheet [(open)]="sheetStart" [title]="tr('pages.stockItem.openNext')">
      @if (q.data(); as s) {
        <p class="hint mb-3">{{ tr('pages.stockItem.openHint', { pendingCount: s.pendingCount, unit: (s.pendingCount < 2 ? 'unitOne' : 'unit') | label: s.unit }) }}</p>
        <gg-date-field [label]="tr('pages.stockItem.openedOn')" [(value)]="startDate" [max]="fmt.today()" />
        <button class="btn btn-primary mt-4" [disabled]="!startDate() || cmdStart.isPending()" (click)="doStart()">{{ cmdStart.isPending() ? tr('common.saving') : tr('pages.money.open') }}</button>
      }
    </gg-sheet>

    <gg-sheet [(open)]="sheetClose" [title]="tr('pages.stockItem.finish')">
      @if (q.data(); as s) {
        @if (openUnit()?.startedOn; as d) { <p class="hint mb-3">{{ tr('pages.stockItem.openedOnFull', { date: fmt.day(d, { relative: false }) }) }}</p> }
        @if (isContinuous(s)) {
          <gg-text-field [label]="tr('pages.stockItem.leftQuantity')" icon="scale" inputmode="decimal" [unit]="'unit' | label: s.unit" [(value)]="closeRemaining"
            [error]="closeRemaining() && closeRemainingValue() === null ? tr('pages.stockItem.enterQuantity') : tooMuch() ? tr('pages.stockItem.only', { openQty: fmt.number(s.openQty!, 3), unit: ('unit' | label: s.unit) }) : null" />
        }
        <gg-date-field class="mt-3" [label]="tr('pages.stockItem.finishedOn')" [(value)]="closeDate" [min]="openUnit()?.startedOn ?? null" [max]="fmt.today()" />
        <button class="btn btn-primary mt-4" [disabled]="!closeDate() || (isContinuous(s) && (closeRemainingValue() === null || tooMuch())) || cmdClose.isPending()" (click)="doClose(s)">{{ cmdClose.isPending() ? tr('common.saving') : tr('pages.stockItem.finish') }}</button>
      }
    </gg-sheet>
  `,
})
export class StockItemPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<StockItem>(() => ['stock-item', this.id()], () => `/stock-items/${this.id()}`);

  protected readonly histPage = 8;
  protected readonly showAllHist = signal(false);
  protected readonly visibleUnits = computed(() => {
    const all = this.q.data()?.units ?? [];
    return this.showAllHist() ? all : all.slice(0, this.histPage);
  });

  protected readonly sheetAdd = signal(false);
  protected readonly addCount = signal(1);
  protected readonly addQty = signal('');
  protected readonly addQtyValue = computed(() => this.parseQty(this.addQty()));
  protected readonly addDate = signal<string>(this.fmt.today());

  protected readonly sheetStart = signal(false);
  protected readonly startDate = signal<string>(this.fmt.today());

  protected readonly sheetClose = signal(false);
  protected readonly closeDate = signal<string>(this.fmt.today());
  protected readonly closeRemaining = signal('');
  protected readonly closeRemainingValue = computed(() => this.parseQty(this.closeRemaining()));
  protected readonly tooMuch = computed(() => { const left = this.q.data()?.openQty ?? null; const v = this.closeRemainingValue(); return left !== null && v !== null && v > left; });

  protected readonly openUnit = computed(() => this.q.data()?.units.find((u) => u.status === 'OPEN'));
  protected readonly canClose = computed(() => { const s = this.q.data(); return !!s && this.session.canWrite() && (s.openCount > 0 || (this.isContinuous(s) && !!s.openQty)); });

  protected readonly cmdAdd = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/add`, body), { success: () => tr('common.added') });
  protected readonly cmdStart = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/start`, body), { success: () => tr('common.open') });
  protected readonly cmdClose = command((api, body: unknown) => api.post(`/stock-items/${this.id()}/close`, body), { success: () => tr('common.finished') });

  isContinuous(s: StockItem): boolean {
    return (CONTINUOUS_UNITS as readonly string[]).includes(s.unit);
  }

  daysSince(date: string): number {
    return Math.round((Date.parse(this.fmt.today()) - Date.parse(date)) / 86400000);
  }

  private parseQty(text: string): number | null {
    const t = text.replace(/\s/g, '');
    return /^\d+(?:[,.]\d{1,3})?$/.test(t) ? Number(t.replace(',', '.')) : null;
  }

  openAdd() {
    this.addCount.set(1);
    this.addQty.set('');
    this.addDate.set(this.fmt.today());
    this.sheetAdd.set(true);
  }

  openStart() {
    this.startDate.set(this.fmt.today());
    this.sheetStart.set(true);
  }

  openClose() {
    this.closeDate.set(this.fmt.today());
    this.closeRemaining.set('');
    this.sheetClose.set(true);
  }

  doAdd(s: StockItem) {
    const date = this.addDate();
    this.cmdAdd.mutate(this.isContinuous(s) ? { date, qty: this.addQtyValue() } : { date, count: this.addCount() }, { onSuccess: () => this.sheetAdd.set(false) });
  }

  doStart() {
    this.cmdStart.mutate({ date: this.startDate() }, { onSuccess: () => this.sheetStart.set(false) });
  }

  doClose(s: StockItem) {
    const date = this.closeDate();
    this.cmdClose.mutate(this.isContinuous(s) ? { date, remainingQty: this.closeRemainingValue() } : { date }, { onSuccess: () => this.sheetClose.set(false) });
  }
}
