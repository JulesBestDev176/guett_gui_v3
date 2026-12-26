import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Order } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, Chips, DateField, Icon, MoneyField, PageHeader, Sheet, StateView, Stepper, TextField, type Option } from '../../../shared/ui';
import { methodsQuery, orderSummary, productArt, whatsappLink } from '../data-access/sales';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-order',
  imports: [Art, AuditMeta, Chips, DateField, Icon, LabelPipe, MoneyField, PageHeader, RouterLink, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data() ? tr('pages.order.title', { code: shortCode(q.data()!.code) }) : tr('common.order')" />
    <div class="page !pb-40">
      @if (q.data(); as o) {
        <section class="hero">
          @if (o.isLate) { <span class="hero-tag hero-tag-late">{{ tr('common.late') }}</span> }
          @else if (o.status === 'DELIVERED' && o.restMinor > 0) { <span class="hero-tag hero-tag-soon">{{ tr('common.leftToPay') }}</span> }
          @else if (open()) { <span class="hero-tag">{{ fmt.day(o.wantedOn) }}</span> }
          @else { <span class="hero-tag">{{ 'order' | label: o.status }}</span> }
          <gg-art [name]="heroArt()" [size]="96" class="hero-art" />
          <p class="hero-value">{{ fmt.number(quantity()) }} <small>{{ unitName() }}</small></p>
          <p class="hero-sub">{{ o.lines.length === 1 ? serverText(o.lines[0]!.label) : tr('pages.order.itemCount', { lines: o.lines.length }) }}<br />{{ tr('pages.order.statusOn', { status: o.status === 'DELIVERED' ? tr('pages.order.delivered') : tr('pages.order.forWord'), date: fmt.day(lastDelivery() ?? o.wantedOn, { relative: false }) }) }}</p>
        </section>

        @if (o.status !== 'CANCELLED') {
          <ol class="relative m-0 mt-4 grid list-none grid-cols-3 p-0" [attr.aria-label]="tr('common.steps')">
            <span class="absolute start-[16.6%] end-[16.6%] top-[20px] border-t-2 border-dotted border-[#93d9ac]" aria-hidden="true"></span>
            @for (s of steps(); track s.label) {
              <li class="relative flex flex-col items-center text-center">
                <span class="egg-shape flex h-[42px] w-[35px] items-center justify-center" [class]="s.state === 'done' ? 'bg-deep text-white' : s.state === 'late' ? 'bg-now text-now-ink' : 'border-[1.5px] border-line-strong bg-white text-text'"><gg-icon [name]="s.state === 'done' ? 'check' : s.icon" [size]="17" [stroke]="s.state === 'done' ? 2.4 : 1.8" /></span>
                <span class="mt-1.5 text-[13.5px] font-semibold">{{ s.label }}</span>
                <span class="tnum text-[13px] text-text">{{ s.note }}</span>
              </li>
            }
          </ol>
        }

        <div class="actions">
          @if (session.canWrite() && payable()) { <button type="button" class="action" (click)="openPay()"><span class="tile"><gg-icon name="cash" [size]="21" /></span>{{ tr('common.payment') }}</button> }
          @if (o.customerPhone) {
            <a class="action" [href]="wa()" target="_blank" rel="noopener"><span class="tile"><gg-icon name="speak" [size]="21" /></span>{{ tr('common.whatsapp') }}</a>
            <a class="action" [href]="'tel:' + o.customerPhone.replaceAll(' ', '')"><span class="tile"><gg-icon name="phone" [size]="21" /></span>{{ tr('common.call') }}</a>
          }
        </div>

        <h2 class="section-title">{{ tr('common.money') }}</h2>
        <div class="card">
          <div class="flex items-baseline justify-between"><span>{{ tr('common.paid') }}</span><b class="tnum text-[20px]">{{ fmt.money(o.paidMinor) }}</b></div>
          <div class="mt-2 h-2 overflow-hidden rounded-full bg-tile-2" aria-hidden="true"><div class="h-full rounded-full bg-brand" [style.width.%]="paidShare()"></div></div>
          <div class="mt-3 flex items-baseline justify-between border-b border-line pb-2.5"><span>{{ tr('common.total') }}</span><b class="tnum text-[17px]">{{ fmt.money(o.totalMinor) }}</b></div>
          <div class="mt-2.5 flex items-baseline justify-between"><span>{{ tr('common.leftToPay') }}</span><b class="tnum text-[20px] text-brand-text">{{ o.restMinor > 0 ? fmt.money(o.restMinor) : tr('common.nothingWord') }}</b></div>
        </div>

        <h2 class="section-title">{{ tr('pages.order.customerAndItems') }}</h2>
        <div class="card-flush">
          <a [routerLink]="['/clients', o.customerId]" class="row">
            <span class="tile"><gg-icon name="users" [size]="21" /></span>
            <span class="row-main"><span class="row-title block">{{ o.customerName }}</span><span class="row-sub block">{{ o.customerPhone ?? tr('common.noPhone') }}</span></span>
            <gg-icon name="chevron" [size]="18" color="var(--color-dash)" />
          </a>
          @for (l of o.lines; track l.id) {
            <div class="row">
              <span class="tile"><gg-art [name]="productArt(l.product)" [size]="30" /></span>
              <span class="row-main"><span class="row-title block">{{ l.quantity }} {{ serverText(l.label) }}</span>
                <span class="row-sub block">{{ tr('pages.order.lineDetail', { amount: fmt.money(l.unitPriceMinor), delivered: l.delivered ? tr('pages.order.deliveredPart', { delivered: l.delivered }) : '', kind: l.reservedOn?.kind === 'WAITLIST' ? tr('pages.order.waitlistPart') : l.reservedOn?.kind === 'BATCH' ? tr('pages.order.hatchPart') : '' }) }}</span></span>
              <b class="tnum shrink-0">{{ fmt.amount(l.quantity * l.unitPriceMinor) }}</b>
            </div>
          }
        </div>

        <h2 class="section-title">{{ tr('common.history') }}</h2>
        <div class="card-flush">
          @for (d of o.deliveries; track d.id) {
            <div class="row"><span class="tile"><gg-icon name="truck" [size]="21" /></span><span class="row-main"><span class="row-title block">{{ tr('pages.order.deliveredCount', { lines: deliveredCount(d.lines) }) }}</span><span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(d.date, { relative: false }), name: d.deliveredBy.name }) }}</span></span></div>
          }
          @for (p of o.payments; track p.id) {
            <div class="row" [class.opacity-50]="p.cancelledAt">
              <span class="tile"><gg-icon name="cash" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ p.amountMinor < 0 ? tr('pages.order.refunded') : tr('common.payment') }}, {{ serverText(p.methodLabel) }}</span><span class="row-sub block">{{ tr('pages.order.paymentLine', { date: fmt.day(p.date, { relative: false }), name: p.receivedBy.name, reference: p.reference ? tr('pages.order.referencePart', { reference: p.reference }) : '', cancelledAt: p.cancelledAt ? tr('pages.order.cancelledPart') : '' }) }}</span></span>
              <b class="tnum shrink-0">{{ fmt.amount(p.amountMinor) }}</b>
            </div>
          }
          <div class="row"><span class="tile"><gg-icon name="calendar" [size]="21" /></span><span class="row-main"><span class="row-title block">{{ tr('pages.order.taken') }}</span><span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(fmt.dateOf(o.meta.createdAt), { relative: false }), name: o.takenBy.name }) }}</span></span></div>
        </div>
        @if (session.canWrite() && open()) { <button class="btn btn-danger mt-5 w-full" (click)="openCancel()">{{ tr('pages.order.cancelOrder') }}</button> }
        <gg-audit-meta [meta]="o.meta" [verb]="tr('pages.order.takenBy')" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite() && q.data()) {
      @if (open()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="openDeliver()">{{ tr('pages.order.deliverSome', { remaining: remaining(), unitName: unitName() }) }}</button></div> }
      @else if (payable()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="openPay()">{{ tr('pages.order.collect', { amount: fmt.money(rest()) }) }}</button></div> }
    }

    <gg-sheet [open]="sheet() !== null" (openChange)="!$event && sheet.set(null)" [title]="sheet() === 'pay' ? tr('pages.order.recordPayment') : sheet() === 'deliver' ? tr('common.deliver') : tr('pages.order.cancelOrder')">
      <p class="hint -mt-2 mb-3">{{ q.data()?.customerName }}</p>
      @switch (sheet()) {
        @case ('pay') {
          <gg-money-field [label]="tr('pages.order.received')" fieldId="amt" [(value)]="amount" />
          <h3 class="label mt-4">{{ tr('pages.order.paidWith') }}</h3>
          <gg-chips [options]="methodOptions()" [(value)]="methodId" [label]="tr('pages.order.paidWith')" />
          @if (needsRef()) { <gg-text-field class="mt-3" [label]="tr('pages.order.reference')" icon="tag" [(value)]="reference" /> }
          <gg-date-field class="mt-3" [label]="tr('common.receivedOn')" [(value)]="date" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!amountMinor() || !methodId() || act.isPending()" (click)="pay()">{{ tr('pages.order.collect', { amount: fmt.money(amountMinor() ?? 0) }) }}</button>
        }
        @case ('deliver') {
          <div class="card-flush">
            @for (l of q.data()?.lines; track l.id) {
              <div class="row"><span class="row-main"><span class="row-title block">{{ serverText(l.label) }}</span><span class="row-sub block">{{ tr('pages.order.toDeliver', { delivered: l.quantity - l.delivered }) }}</span></span><gg-stepper [value]="deliver()[l.id] ?? 0" (valueChange)="setDeliver(l.id, $event)" [max]="l.quantity - l.delivered" [label]="l.label" /></div>
            }
          </div>
          <p class="hint mt-2 px-1">{{ tr('pages.order.laterHint') }}</p>
          <gg-date-field class="mt-3" [label]="tr('pages.order.deliveredOn')" [(value)]="date" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!deliverTotal() || act.isPending()" (click)="doDeliver()">{{ tr('pages.order.deliverTotal', { deliverTotal: deliverTotal() }) }}</button>
        }
        @case ('cancel') {
          <h3 class="label">{{ tr('pages.order.why') }}</h3>
          <gg-chips [options]="reasons" [(value)]="reasonKind" [label]="tr('pages.order.why')" />
          @if (reasonKind() === 'OTHER') { <gg-text-field class="mt-3" [label]="tr('common.reason')" icon="edit" [(value)]="cancelReason" [maxlength]="200" /> }
          @if ((q.data()?.paidMinor ?? 0) > 0) {
            <h3 class="label mt-4">{{ tr('pages.order.advancePaidAmount', { amount: fmt.money(q.data()!.paidMinor) }) }}</h3>
            <div class="grid grid-cols-2 gap-2.5" role="radiogroup" [attr.aria-label]="tr('pages.order.advancePaid')">
              <button type="button" role="radio" class="choice" [attr.aria-checked]="refund()" (click)="refund.set(true)"><b>{{ tr('pages.order.refund') }}</b><span class="hint">{{ tr('pages.order.refundHint') }}</span></button>
              <button type="button" role="radio" class="choice" [attr.aria-checked]="!refund()" (click)="refund.set(false)"><b>{{ tr('pages.order.keep') }}</b><span class="hint">{{ tr('pages.order.keepHint') }}</span></button>
            </div>
          }
          <p class="hint mt-3">{{ tr('pages.order.releaseHint') }}</p>
          <button class="btn btn-danger mt-4 w-full" [disabled]="reason().length < 3 || act.isPending()" (click)="cancel()">{{ tr('pages.order.cancelOrder') }}</button>
        }
      }
    </gg-sheet>
  `,
})
export class OrderPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  /** `?action=payer` ouvre directement le paiement (depuis la fiche du client). */
  readonly action = input<string>();
  protected readonly productArt = productArt;
  protected readonly q = query<Order>(() => ['order', this.id()], () => `/orders/${this.id()}`);
  private readonly methods = methodsQuery();
  protected readonly sheet = signal<'pay' | 'deliver' | 'cancel' | null>(null);
  protected readonly methodId = signal<string | null>(null);
  protected readonly deliver = signal<Record<string, number>>({});
  protected readonly amount = signal('');
  protected readonly amountMinor = computed(() => this.fmt.parseMoney(this.amount()));
  protected readonly reference = signal('');
  protected readonly date = signal<string>(this.fmt.today());
  protected readonly reasons: Option<string>[] = [{ value: tr('pages.order.customerQuits'), label: tr('pages.order.customerQuits') }, { value: tr('pages.order.outOfStock'), label: tr('pages.order.outOfStock') }, { value: tr('pages.order.mistake'), label: tr('pages.order.mistake') }, { value: 'OTHER', label: tr('common.other') }];
  protected readonly reasonKind = signal<string | null>(tr('pages.order.customerQuits'));
  protected readonly cancelReason = signal('');
  protected readonly reason = computed(() => (this.reasonKind() === 'OTHER' ? this.cancelReason().trim() : (this.reasonKind() ?? '')));
  protected readonly refund = signal(true);

  private readonly lines = computed(() => this.q.data()?.lines ?? []);
  protected readonly quantity = computed(() => this.lines().reduce((a, l) => a + l.quantity, 0));
  protected readonly remaining = computed(() => this.lines().reduce((a, l) => a + l.quantity - l.delivered, 0));
  protected readonly unitName = computed(() => {
    const eggs = this.lines().filter((l) => l.product !== 'BIRD').length;
    return eggs === this.lines().length ? tr('pages.order.eggsWord') : eggs ? tr('pages.order.itemsWord') : tr('common.birds');
  });
  protected readonly heroArt = computed(() => (this.lines().every((l) => l.product !== 'BIRD') ? 'eggs' as const : 'chicks' as const));
  protected readonly rest = computed(() => this.q.data()?.restMinor ?? 0);
  protected readonly payable = computed(() => this.rest() > 0 && this.q.data()?.status !== 'CANCELLED');
  protected readonly paidShare = computed(() => { const o = this.q.data(); return o && o.totalMinor > 0 ? Math.min(100, Math.max(0, (o.paidMinor / o.totalMinor) * 100)) : 0; });
  protected readonly lastDelivery = computed(() => (this.q.data()?.status === 'DELIVERED' ? this.q.data()!.deliveries.map((d) => d.date).sort().at(-1) : undefined));

  protected readonly steps = computed(() => {
    const o = this.q.data();
    if (!o) return [];
    const delivered = o.status === 'DELIVERED';
    const ready = delivered || o.lines.every((l) => l.reservedOn?.kind === 'LOT' || l.reservedOn?.kind === 'EGGS' || l.delivered >= l.quantity);
    const short = (d: string) => this.fmt.day(d, { relative: false });
    return [
      { label: tr('pages.order.ordered'), icon: 'calendar' as const, state: 'done' as const, note: short(this.fmt.dateOf(o.meta.createdAt)) },
      { label: tr('pages.order.ready'), icon: 'box' as const, state: ready ? ('done' as const) : ('todo' as const), note: ready ? tr('pages.order.reservedState') : tr('pages.order.notYet') },
      { label: tr('pages.order.delivered'), icon: 'flag' as const, state: delivered ? ('done' as const) : o.isLate ? ('late' as const) : ('todo' as const), note: o.isLate ? tr('common.late') : short(this.lastDelivery() ?? o.wantedOn) },
    ];
  });
  protected readonly open = computed(() => !!this.q.data() && !['DELIVERED', 'CANCELLED'].includes(this.q.data()!.status));
  protected readonly methodOptions = computed<Option<string | null>[]>(() => (this.methods.data() ?? []).filter((m) => m.active).map((m) => ({ value: m.id, label: serverText(m.label) })));
  protected readonly needsRef = computed(() => this.methods.data()?.find((m) => m.id === this.methodId())?.requiresReference ?? false);
  protected readonly deliverTotal = computed(() => Object.values(this.deliver()).reduce((a, b) => a + b, 0));
  protected readonly wa = computed(() => {
    const o = this.q.data();
    if (!o) return '';
    return whatsappLink(tr('pages.order.whatsappText', { customerName: o.customerName, code: o.code, orderSummary: orderSummary(o), date: this.fmt.day(o.wantedOn).toLowerCase(), amount: this.fmt.money(o.restMinor) }), o.customerPhone);
  });
  protected readonly act = command((api, x: { path: string; body: object }) => api.post(`/orders/${this.id()}/${x.path}`, x.body), { success: () => tr('common.saved') });

  constructor() {
    let asked = false;
    effect(() => {
      if (asked || this.action() !== 'payer' || !this.payable() || !this.session.canWrite()) return;
      asked = true;
      untracked(() => this.openPay());
    });
    effect(() => { const m = this.methods.data(); if (m?.length && !this.methodId()) this.methodId.set(m[0]!.id); });
  }

  deliveredCount(lines: Array<{ quantity: number }>) {
    return lines.reduce((a, l) => a + l.quantity, 0);
  }
  setDeliver(id: string, v: number) {
    this.deliver.update((d) => ({ ...d, [id]: v }));
  }
  /** « CMD-2026-0041 » → « 0041 ». */
  shortCode(code: string) {
    return code.split('-').at(-1) ?? code;
  }

  openPay() {
    this.amount.set(this.fmt.amount(this.rest()));
    this.reference.set('');
    this.date.set(this.fmt.today());
    this.sheet.set('pay');
  }
  openDeliver() {
    this.deliver.set(Object.fromEntries(this.lines().map((l) => [l.id, l.quantity - l.delivered])));
    this.date.set(this.fmt.today());
    this.sheet.set('deliver');
  }
  openCancel() {
    this.reasonKind.set(tr('pages.order.customerQuits'));
    this.cancelReason.set('');
    this.refund.set(true);
    this.sheet.set('cancel');
  }

  private done = () => this.sheet.set(null);
  pay() {
    this.act.mutate({ path: 'payments', body: { date: this.date(), amountMinor: this.amountMinor(), methodId: this.methodId(), reference: this.reference().trim() || undefined } }, { onSuccess: this.done });
  }
  doDeliver() {
    const lines = Object.entries(this.deliver()).filter(([, q]) => q > 0).map(([lineId, quantity]) => ({ lineId, quantity }));
    this.act.mutate({ path: 'deliveries', body: { date: this.date(), lines } }, { onSuccess: this.done });
  }
  cancel() {
    this.act.mutate({ path: 'cancel', body: { reason: this.reason(), refund: this.refund() } }, { onSuccess: this.done });
  }
}
