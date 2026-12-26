import { ChangeDetectionStrategy, Component, input, type OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { AdHistoryEntry, AdminAd, AdminAdPayment, AdminMessage, AdminReport, AdSettingsInput, AdSettingsView, AdStateCode, Page as Results } from '@guettgui/contracts';
import { initials, whatsapp } from '../core/market';
import { Load, Page } from '../core/page';
import { Field, Problem, Switch } from '../ui/form';
import { Icon } from '../ui/icon';
import { Empty, Pager, StateBadge, Thumb, Wait } from '../ui/parts';
import { AuditMeta, Head } from '../ui/space';

const OnPush = ChangeDetectionStrategy.OnPush;
const host = { style: 'display:contents' };

/** Numéro d'un vendeur, prêt pour WhatsApp. */
@Component({
  selector: 'gm-seller-phone',
  changeDetection: OnPush,
  host,
  template: `<a class="strong" [href]="wa(phone())" target="_blank" rel="noopener">{{ market.phone(phone()) }}</a>`,
})
export class SellerPhone extends Page {
  readonly phone = input.required<string>();
  protected readonly wa = whatsapp;
}

/** Saisie d'un motif, envoyé au vendeur ou gardé dans l'historique. */
@Component({
  selector: 'gm-reason',
  changeDetection: OnPush,
  host,
  template: `<form class="row" style="flex:1 1 280px" (submit)="submit($event)"><input class="input" style="min-height:44px;flex:1 1 180px;width:auto" name="reason" required minlength="3" maxlength="300" [attr.aria-label]="t('admin.reason')" [placeholder]="hint()" /><button class="btn mini" [disabled]="waiting()">{{ action() }}</button><button type="button" class="btn mini soft" (click)="cancel()()">{{ t('common.cancel') }}</button></form>`,
})
export class Reason extends Page {
  readonly hint = input.required<string>();
  readonly action = input.required<string>();
  readonly waiting = input.required<boolean>();
  readonly send = input.required<(reason: string) => void>();
  readonly cancel = input.required<() => void>();
  protected submit(e: Event) {
    this.send()(this.fields(e)['reason'] ?? '');
  }
}

/** Paiements à décider, ou déjà décidés. */
@Component({
  selector: 'gm-payment-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: OnPush,
  host,
  template: `<nav class="row" style="--gap:6px" [attr.aria-label]="t('space.payments')"><a class="chip" routerLink="/admin/paiements" routerLinkActive ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">{{ t('payments.waiting') }}</a><a class="chip" routerLink="/admin/paiements/historique" routerLinkActive ariaCurrentWhenActive="page">{{ t('admin.history') }}</a></nav>`,
})
export class PaymentTabs extends Page {}

@Component({
  selector: 'gm-admin-payments',
  imports: [RouterLink, Empty, Head, PaymentTabs, Reason, SellerPhone, Thumb, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.payments')" [sub]="t('admin.paymentsSub')" /><gm-payment-tabs /><gm-wait [of]="load" />
    @if (load.data(); as all) { @for (p of all; track p.id) { <article class="card stack" style="--gap:14px"><div class="row" style="--gap:16px"><gm-thumb [photo]="p.ad.photos[0]" [art]="p.ad.art" [color]="colors[p.ad.color]" /><div style="flex:1 1 220px"><h2 style="font-size:22px;overflow-wrap:anywhere">{{ p.ad.title }}</h2><span class="small muted">{{ t('mine.reference', { number: p.ad.number }) }}, {{ market.date(p.createdAt) }}</span><br /><gm-seller-phone [phone]="p.ad.phone" /></div><div><strong class="num" style="font-size:28px">{{ market.money(p.amountMinor) }}</strong><br /><span class="small">{{ p.extension ? t('admin.extension', { count: p.months }) : t('admin.first', { count: p.months }) }}</span></div></div>
        @if (p.ad.about) { <p class="muted" style="white-space:pre-line;overflow-wrap:anywhere">{{ p.ad.about }}</p> }
        @if (!p.ad.phoneVerified) { <label class="row" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" style="width:22px;height:22px;flex:none" [checked]="checked() === p.id" (change)="checked.set(checked() === p.id ? '' : p.id)" /><span>{{ t('admin.phoneCheck') }}</span></label> }
        @if (refusing() === p.id) { <gm-reason [hint]="t('admin.refuseHint')" [action]="t('admin.refuse')" [waiting]="busy()" [send]="refuse" [cancel]="close" /> }
        @else { <div class="row"><button type="button" class="btn mini" [disabled]="busy() || (!p.ad.phoneVerified && checked() !== p.id)" (click)="confirm(p)">{{ p.amountMinor ? t('admin.paid') : t('nav.publish') }}</button><button type="button" class="btn mini soft" (click)="refusing.set(p.id)">{{ t('admin.refuse') }}</button><a class="link small" [routerLink]="['/admin/annonces']" [queryParams]="{ q: p.ad.number }">{{ t('admin.open') }}</a></div> }</article> }
      @empty { <div class="card"><gm-empty art="rooster" [title]="t('admin.noPending')" /></div> } }`,
})
export class AdminPayments extends Page {
  protected readonly load = new Load(() => this.api.get<AdminAdPayment[]>('/market/admin/payments'));
  protected readonly refusing = signal('');
  protected readonly checked = signal('');
  protected readonly close = () => this.refusing.set('');

  protected confirm(p: AdminAdPayment) {
    void this.act(async () => {
      this.load.data.set(await this.api.post<AdminAdPayment[]>(`/market/admin/payments/${p.id}/confirm`, { phoneChecked: this.checked() === p.id }));
      this.toast.show(p.extension ? this.t('admin.extended') : this.t('admin.published'));
    });
  }
  protected readonly refuse = (reason: string) => {
    void this.act(async () => {
      this.load.data.set(await this.api.post<AdminAdPayment[]>(`/market/admin/payments/${this.refusing()}/refuse`, { reason }));
      this.close();
    });
  };
}

const STATES: AdStateCode[] = ['WAITING', 'ONLINE', 'REFUSED', 'ENDED', 'SOLD', 'WITHDRAWN', 'BLOCKED'];

@Component({
  selector: 'gm-admin-listings',
  imports: [RouterLink, AuditMeta, Empty, Head, Icon, Pager, Reason, SellerPhone, StateBadge, Thumb, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.listings')" /><div class="row"><label class="field" for="q" style="flex:1 1 260px;max-width:420px"><span class="sr-only">{{ t('common.search') }}</span><input id="q" type="search" [placeholder]="t('admin.searchHint')" style="background:#fff" [value]="word()" (input)="search($event)" /></label><label class="field" for="state"><span class="sr-only">{{ t('admin.state') }}</span><select id="state" style="background:#fff" (change)="filter($event)"><option value="">{{ t('admin.allStates') }}</option>@for (s of states; track s) { <option [value]="s" [selected]="s === state">{{ t('state.' + s) }}</option> }</select></label></div><gm-wait [of]="load" />
    @if (load.data(); as p) { @for (a of p.items; track a.id) { <article class="card stack" style="--gap:12px"><div class="row" style="--gap:16px"><gm-thumb [photo]="a.photos[0]" [art]="a.art" [color]="colors[a.color]" /><div style="flex:1 1 240px"><h2 style="font-size:22px;overflow-wrap:anywhere"><bdi>{{ a.title }}</bdi></h2><span class="small muted">{{ t('mine.reference', { number: a.number }) }}, <bdi>{{ a.city }}</bdi>@if (a.endsOn) {, {{ t('admin.until', { date: market.day(a.endsOn) }) }}}</span><br />@if (a.firstName) { <strong><bdi>{{ a.firstName }} {{ a.lastName }}</bdi></strong>&ngsp; }<gm-seller-phone [phone]="a.phone" />@if (!a.phoneVerified) { <span class="small muted">&ngsp;{{ t('admin.unproven') }}</span> }</div><strong class="num">{{ market.money(a.priceMinor) }}</strong><gm-state [state]="a.state" /></div>
        @if (a.reason) { <p class="strong" dir="auto">{{ a.reason }}</p> }
        <details style="border:0"><summary style="min-height:44px;font-size:15px;padding:0">{{ t('admin.history') }}<gm-icon name="next" /></summary><p class="small muted">{{ t('admin.counts', { views: a.views, contacts: a.contacts, reports: a.reports }) }}</p>@for (h of a.history; track $index) { <div class="line small" style="justify-content:flex-start;padding:8px 0"><span class="muted" style="flex:0 0 70px">{{ market.date(h.at) }}</span><span><strong>{{ t('history.' + h.action) }}</strong>, {{ h.by }}@if (h.detail) {. <bdi>{{ detail(h) }}</bdi>}</span></div> }</details>
        @if (asking()?.id === a.id) { <gm-reason [hint]="t('admin.reason')" [action]="asking()?.phone ? t('admin.blockPhone') : t('admin.remove')" [waiting]="busy()" [send]="block" [cancel]="close" /> }
        @else { <div class="row">@if (a.state === 'ONLINE') { <a class="btn mini outline" [routerLink]="['/annonces', a.id]">{{ t('done.see') }}</a> }@if (a.state === 'BLOCKED') { <button type="button" class="btn mini soft" [disabled]="busy()" (click)="putBack(a)">{{ t('admin.putBack') }}</button> } @else { <button type="button" class="btn mini soft" (click)="asking.set({ id: a.id })">{{ t('admin.remove') }}</button> }@if (!a.phoneBlocked) { <button type="button" class="btn mini soft" (click)="asking.set({ id: a.id, phone: a.phone })">{{ t('admin.blockPhone') }}</button> }</div> }<gm-audit-meta [meta]="a.meta" /></article> }
      @empty { <div class="card"><gm-empty art="sheep" [title]="t('listings.none')" /></div> }<gm-pager [page]="p.page" [total]="p.total" [size]="p.pageSize" [go]="turn" /> }`,
})
export class AdminListings extends Page implements OnInit {
  /** Recherche ouverte depuis un paiement ou un signalement. */
  readonly q = input<string>();
  /** État choisi depuis le tableau de bord. */
  readonly etat = input<string>();
  protected readonly states = STATES;
  protected readonly word = signal('');
  protected readonly asking = signal<{ id: string; phone?: string } | null>(null);
  protected readonly close = () => this.asking.set(null);
  protected state = '';
  private page = 1;
  private timer = 0;
  protected readonly load = new Load(() => this.api.get<Results<AdminAd>>('/market/admin/listings', { q: this.word(), state: this.state, page: this.page }), false);

  ngOnInit() {
    this.word.set(this.q() ?? '');
    this.state = STATES.find((s) => s === this.etat()) ?? '';
    void this.load.run();
  }
  protected search(e: Event) {
    this.word.set((e.target as HTMLInputElement).value.trim());
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.turn(1), 250);
  }
  protected filter(e: Event) {
    this.state = (e.target as HTMLSelectElement).value;
    this.turn(1);
  }
  protected readonly turn = (p: number) => { this.page = p; void this.load.run(); };
  protected detail(h: AdHistoryEntry) {
    if (h.action === 'PUBLISHED') return this.t('admin.untilDay', { date: this.market.day(h.detail ?? '') });
    return h.action === 'REQUESTED' ? this.t('offer.months', { count: h.detail }) : h.detail;
  }
  private replace(ad: AdminAd) {
    this.load.data.update((p) => p && { ...p, items: p.items.map((x) => (x.id === ad.id ? ad : x)) });
  }
  protected readonly block = (reason: string) => {
    const target = this.asking();
    if (!target) return;
    void this.act(async () => {
      if (target.phone) {
        await this.api.post('/market/admin/phones/block', { phone: target.phone, reason });
        await this.load.run();
      } else this.replace(await this.api.post<AdminAd>(`/market/admin/listings/${target.id}/block`, { blocked: true, reason }));
      this.close();
    });
  };
  protected putBack(a: AdminAd) {
    void this.act(async () => this.replace(await this.api.post<AdminAd>(`/market/admin/listings/${a.id}/block`, { blocked: false })));
  }
}

@Component({
  selector: 'gm-admin-reports',
  imports: [RouterLink, Empty, Head, StateBadge, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.reports')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="card">@for (r of all; track r.id) { <div class="line" style="flex-wrap:wrap"><div style="flex:1 1 260px"><strong>{{ t('reportReason.' + r.reason) }}</strong><br /><bdi>{{ r.ad.title }}</bdi>, <span class="small muted">{{ t('mine.reference', { number: r.ad.number }) }}, {{ market.phone(r.ad.phone) }}, {{ market.date(r.createdAt) }}</span>@if (r.body) { <p style="white-space:pre-line;overflow-wrap:anywhere" dir="auto">{{ r.body }}</p> }</div><gm-state [state]="r.ad.state" /><div class="row"><a class="btn mini soft" routerLink="/admin/annonces" [queryParams]="{ q: r.ad.number }">{{ t('admin.open') }}</a>@if (!r.handled) { <button type="button" class="btn mini" [disabled]="busy()" (click)="handle(r)">{{ t('admin.handled') }}</button> }</div></div> } @empty { <gm-empty art="goat" [title]="t('admin.noReport')" /> }</div> }`,
})
export class AdminReports extends Page {
  protected readonly load = new Load(() => this.api.get<AdminReport[]>('/market/admin/reports'));
  protected handle(r: AdminReport) {
    void this.act(async () => this.load.data.set(await this.api.post<AdminReport[]>(`/market/admin/reports/${r.id}/handle`)));
  }
}

@Component({
  selector: 'gm-admin-messages',
  imports: [Empty, Head, Icon, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('admin.messages')" /><gm-wait [of]="load" />
    @if (load.data(); as all) { <div class="card">@for (m of all; track m.id) { <div class="line" style="flex-wrap:wrap"><span class="avatar">{{ letters(m.name) }}</span><div style="flex:1 1 240px"><strong><bdi>{{ m.name }}</bdi></strong>&ngsp;<span class="small muted">{{ m.subject }}, {{ market.date(m.createdAt) }}</span><p style="white-space:pre-line" dir="auto">{{ m.body }}</p></div><div class="row"><a class="btn mini soft" [href]="wa(m.phone)" target="_blank" rel="noopener"><gm-icon name="message" />{{ t('admin.reply') }}</a>@if (!m.handled) { <button type="button" class="btn mini" [disabled]="busy()" (click)="handle(m)">{{ t('admin.handled') }}</button> }</div></div> } @empty { <gm-empty art="goat" [title]="t('admin.noMessage')" /> }</div> }`,
})
export class AdminMessages extends Page {
  protected readonly load = new Load(() => this.api.get<AdminMessage[]>('/market/admin/messages'));
  protected readonly letters = initials;
  protected readonly wa = whatsapp;
  protected handle(m: AdminMessage) {
    void this.act(async () => this.load.data.set(await this.api.post<AdminMessage[]>(`/market/admin/messages/${m.id}/handle`)));
  }
}

@Component({
  selector: 'gm-admin-settings',
  imports: [AuditMeta, Field, Head, Icon, Problem, Switch, Wait],
  changeDetection: OnPush,
  host,
  template: `<gm-head [title]="t('space.settings')" /><gm-wait [of]="load" />
    @if (load.data(); as s) { <form class="card stack" style="--gap:26px" (submit)="save($event)">
        <section class="stack"><h2>{{ t('settings.price') }}</h2><div class="row between" style="flex-wrap:nowrap"><div><strong>{{ t('settings.paid') }}</strong><p class="small muted">{{ paid() ? t('settings.paidOn') : t('settings.paidOff') }}</p></div><gm-switch [on]="paid()" [label]="t('settings.paid')" [change]="setPaid" /></div><gm-field name="monthly" type="money" [label]="t('settings.monthly', { currency: market.config.currency.displaySymbol })" [help]="t('settings.monthlyHelp')" [required]="true" [value]="market.toMajor(s.monthlyMinor)" />
          @for (d of durations(); track d.key) { <div class="row" style="align-items:flex-end;flex-wrap:nowrap"><gm-field [name]="'months' + d.key" [label]="t('settings.months')" [numeric]="true" [required]="true" [value]="d.months" /><gm-field [name]="'discount' + d.key" [label]="t('settings.discount')" [numeric]="true" [required]="true" [value]="d.discount" /><button type="button" class="round" style="margin-bottom:4px" [disabled]="durations().length < 2" [attr.aria-label]="t('settings.removeDuration')" (click)="removeDuration(d.key)"><gm-icon name="close" [size]="16" /></button></div> }
          @if (durations().length < 8) { <button type="button" class="btn mini soft" style="align-self:flex-start" (click)="addDuration()"><gm-icon name="plus" [size]="18" />{{ t('settings.addDuration') }}</button> }</section>
        <section class="stack"><h2>{{ t('settings.payment') }}</h2><div class="two"><gm-field name="paymentPhone" type="tel" [label]="t('settings.paymentPhone')" [value]="local(s.paymentPhone)" /><gm-field name="contactPhone" type="tel" [label]="t('settings.contactPhone')" [value]="local(s.contactPhone)" /></div><gm-field name="paymentLink" [label]="t('settings.paymentLink')" [hint]="'https://pay.wave.com/m/…'" [help]="t('settings.paymentLinkHelp')" [max]="300" [value]="s.paymentLink" /><gm-field name="paymentInfo" [label]="t('settings.paymentInfo')" [hint]="t('settings.paymentInfoHint')" [long]="true" [max]="600" [value]="s.paymentInfo" /></section>
        <section class="stack"><h2>{{ t('settings.site') }}</h2><div class="two"><gm-field name="photosMax" [label]="t('settings.photosMax')" [numeric]="true" [required]="true" [value]="'' + s.photosMax" /><gm-field name="reminderDays" [label]="t('settings.reminderDays')" [numeric]="true" [required]="true" [value]="'' + s.reminderDays" /><gm-field name="soldDays" [label]="t('settings.soldDays')" [numeric]="true" [required]="true" [value]="'' + s.soldDays" /></div><gm-field name="siteUrl" [label]="t('settings.siteUrl')" [max]="200" [value]="s.siteUrl || here" /></section>
        <gm-problem [text]="problem()" /><button class="btn" style="align-self:flex-start" [disabled]="busy()">{{ t('common.save') }}</button><gm-audit-meta [meta]="s.meta" /></form> }`,
})
export class AdminSettings extends Page {
  protected readonly here = document.baseURI.replace(/\/$/, '');
  protected readonly durations = signal<Array<{ key: number; months: string; discount: string }>>([]);
  protected readonly paid = signal(false);
  protected readonly setPaid = (on: boolean) => this.paid.set(on);
  private next = 0;
  protected readonly load = new Load(async () => {
    const s = await this.api.get<AdSettingsView>('/market/admin/settings');
    this.show(s);
    return s;
  });

  private show(s: AdSettingsView) {
    this.paid.set(s.paid);
    this.durations.set(s.durations.map((d) => ({ key: ++this.next, months: String(d.months), discount: String(d.discountPercent) })));
  }
  protected local(phone: string | null) {
    return phone ? this.market.digits(phone) : '';
  }
  protected addDuration() {
    this.durations.update((l) => [...l, { key: ++this.next, months: '', discount: '0' }]);
  }
  protected removeDuration(key: number) {
    this.durations.update((l) => l.filter((d) => d.key !== key));
  }

  protected save(e: Event) {
    const f = this.fields(e);
    const whole = (name: string) => (/^\d+$/.test(f[name] ?? '') ? Number(f[name]) : NaN);
    const body: AdSettingsInput = {
      paid: this.paid(), monthlyMinor: this.market.toMinor(f['monthly'] ?? ''), durations: this.durations().map((d) => ({ months: whole(`months${d.key}`), discountPercent: whole(`discount${d.key}`) })),
      paymentPhone: f['paymentPhone'] ?? '', paymentInfo: f['paymentInfo'] ?? '', paymentLink: f['paymentLink'] ?? '', contactPhone: f['contactPhone'] ?? '',
      photosMax: whole('photosMax'), reminderDays: whole('reminderDays'), soldDays: whole('soldDays'), siteUrl: f['siteUrl'] ?? '',
    };
    if ([body.monthlyMinor, body.photosMax, body.reminderDays, body.soldDays, ...body.durations.flatMap((d) => [d.months, d.discountPercent])].some(Number.isNaN)) {
      this.problem.set(this.t('settings.digits'));
      return;
    }
    void this.act(async () => {
      const s = await this.api.patch<AdSettingsView>('/market/admin/settings', body, this.load.data()?.meta.version);
      this.show(s);
      this.load.data.set(s);
      this.toast.show(this.t('common.saved'));
      await this.market.load();
    }, true);
  }
}
