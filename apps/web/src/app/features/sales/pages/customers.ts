import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Customer, MoneySummary } from '@guettgui/contracts';
import { command, pagedQuery, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Art, Avatar, Chips, PageHeader, Sheet, StateView, TextField, type Option } from '../../../shared/ui';
import { Pager } from '../../../shared/ui/pager';
import { channelsQuery } from '../data-access/sales';
import { tr } from '../../../core/i18n/i18n';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-customers',
  imports: [Art, Avatar, Chips, PageHeader, Pager, RouterLink, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.customers')" />
    <div class="page !pb-40">
      @if (owed(); as o) {
        <section class="hero mb-3.5">
          <gg-art name="cash" [size]="60" class="hero-art" />
          <p class="hero-value !text-[34px]">{{ fmt.money(o.total) }}</p>
          <p class="hero-sub">{{ tr('common.toCollectFrom', { count: o.customers }) }}</p>
        </section>
      }
      <gg-text-field [label]="tr('common.nameOrPhone')" icon="search" [(value)]="search" />
      @if (q.isPending()) { <div class="mt-3"><gg-state kind="loading" /></div> }
      @else if (!q.data()?.length) { <div class="mt-3"><gg-state [title]="search() ? tr('pages.customers.notFound') : tr('pages.customers.none')" [message]="search() ? tr('pages.customers.tryOther') : tr('pages.customers.addFirst')" icon="users" /></div> }
      @else {
        <div class="card-flush mt-3">
          @for (c of q.data(); track c.id) {
            <a [routerLink]="['/clients', c.id]" class="row">
              <gg-avatar [name]="c.name" [size]="42" />
              <span class="row-main"><span class="row-title block">{{ serverText(c.name) }}</span><span class="row-sub block">{{ [c.phone && fmt.ltr(c.phone), c.zone].filter(isText).join(', ') || tr('common.noPhone') }}</span></span>
              @if (c.balanceMinor > 0) { <b class="tnum shrink-0 text-end">{{ fmt.amount(c.balanceMinor) }}<span class="row-sub block font-normal">{{ tr('common.toCollectWord') }}</span></b> }
              @else if (c.balanceMinor < 0) { <span class="badge badge-good shrink-0">{{ tr('pages.customers.advance', { amount: fmt.amount(-c.balanceMinor) }) }}</span> }
              @else { <span class="badge shrink-0">{{ tr('pages.customers.upToDate') }}</span> }
            </a>
          }
        </div>
      }
      <gg-pager [page]="q.page" [hasNext]="q.hasNext()" [busy]="q.isPending()" />
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="openAdd()">{{ tr('pages.customers.newCustomer') }}</button></div> }

    <gg-sheet [(open)]="sheetAdd" [title]="tr('pages.customers.newCustomer')">
      <gg-text-field [label]="tr('common.name')" icon="user" [(value)]="newName" [error]="submitted() ? nameErr() || null : null" />
      <gg-text-field class="mt-3" [label]="tr('common.phoneOptional')" icon="phone" type="tel" inputmode="tel" [(value)]="newPhone" [error]="submitted() ? phoneErr() || null : null" />
      <gg-text-field class="mt-3" [label]="tr('pages.customers.area')" icon="house" [(value)]="newZone" />
      @if (channelOptions().length) {
        <h3 class="label mt-4">{{ tr('common.howKnown') }}</h3>
        <gg-chips [options]="channelOptions()" [(value)]="channelId" [label]="tr('common.howKnown')" />
      }
      <button class="btn btn-primary mt-5" [disabled]="save.isPending()" (click)="create()">{{ save.isPending() ? tr('common.adding') : tr('common.add') }}</button>
    </gg-sheet>
  `,
})
export class CustomersPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  protected readonly search = signal('');
  protected readonly q = pagedQuery<Customer>(() => ['customers'], () => '/customers', () => ({ q: this.search() }), 15);

  private readonly money = query<MoneySummary>(() => ['money', 'all'], () => '/money/summary', () => ({ month: 'all' }));
  protected readonly owed = computed(() => {
    const list = this.money.data()?.receivables ?? [];
    return list.length ? { total: list.reduce((a, r) => a + r.amountMinor, 0), customers: list.length } : null;
  });
  private readonly channels = channelsQuery();
  protected readonly channelOptions = computed<Option<string | null>[]>(() => (this.channels.data() ?? []).filter((c) => c.active).map((c) => ({ value: c.id, label: serverText(c.label) })));
  protected readonly channelId = signal<string | null>(null);
  protected readonly isText = (v: string | null): v is string => !!v;

  protected readonly sheetAdd = signal(false);
  protected readonly submitted = signal(false);
  protected readonly newName = signal('');
  protected readonly newPhone = signal('');
  protected readonly newZone = signal('');

  protected readonly nameErr = computed(() => {
    const v = this.newName().trim();
    if (!v) return tr('pages.customers.writeName');
    if (v.length < 2) return tr('pages.customers.twoLetters');
    return '';
  });

  protected readonly phoneErr = computed(() => {
    const v = this.newPhone().trim();
    if (!v) return '';
    const digits = v.replace(/\D/g, '');
    if (digits.length < 6) return tr('pages.customers.shortNumber');
    if (!/^[+\d\s\-().]+$/.test(v)) return tr('pages.customers.digitsOnly');
    return '';
  });

  protected readonly save = command((api, body: unknown) => api.post('/customers', body), { success: () => tr('pages.customers.done') });

  openAdd() {
    this.sheetAdd.set(true);
    this.submitted.set(false);
    this.newName.set('');
    this.newPhone.set('');
    this.newZone.set('');
    this.channelId.set(null);
  }

  create() {
    this.submitted.set(true);
    if (this.nameErr() || this.phoneErr()) return;
    this.save.mutate(
      { name: this.newName().trim(), phone: this.newPhone().trim() || undefined, zone: this.newZone().trim() || undefined, channelId: this.channelId() ?? undefined },
      { onSuccess: () => { this.sheetAdd.set(false); } }
    );
  }
}
