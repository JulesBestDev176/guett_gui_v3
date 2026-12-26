import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdMetric, AdminMarketOverview, StatsPeriod } from '@guettgui/contracts';
import { Load, Page } from '../core/page';
import { Chart, type ChartPoint, type RankRow, Ranks } from '../ui/chart';
import { Icon } from '../ui/icon';
import { StateBadge, Wait } from '../ui/parts';
import { Head, Stat } from '../ui/space';

const METRICS: AdMetric[] = ['cashed', 'ads', 'sellers', 'views', 'contacts'];
const PERIODS: StatsPeriod[] = ['week', 'month', 'year'];

@Component({
  selector: 'gm-admin-home',
  imports: [Chart, Head, Icon, Ranks, RouterLink, Stat, StateBadge, Wait],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `<gm-head [title]="t('admin.today')" /><gm-wait [of]="load" />
    @if (load.data(); as o) { @if (!o.paymentReady) { <section class="card row between" [style.background]="colors.sun"><p class="strong">{{ t('admin.noPayment') }}</p><a class="btn mini" routerLink="/admin/reglages">{{ t('space.settings') }}</a></section> }
      @if (o.free) { <section class="card row between" [style.background]="colors.lemon"><p class="strong">{{ t('admin.free') }}</p><a class="btn mini" routerLink="/admin/reglages">{{ t('admin.changeFree') }}</a></section> }
      @if (o.failedMessages) { <section class="card" [style.background]="colors.coral"><p class="strong">{{ t('admin.failedMessages', { count: o.failedMessages }) }}</p></section> }
      <div class="stats"><gm-stat [color]="colors.sun" [label]="t('admin.toConfirm')" [value]="o.payments" [note]="o.payments ? market.money(o.pendingMinor) : ''" link="/admin/paiements" /><gm-stat [color]="colors.mint" [label]="t('admin.online')" [value]="o.online" [note]="o.endingSoon ? t('admin.endingSoon', { count: o.endingSoon }) : ''" link="/admin/annonces" [query]="{ etat: 'ONLINE' }" /><gm-stat [color]="colors.coral" [label]="t('space.reports')" [value]="o.reports" link="/admin/signalements" /><gm-stat [color]="colors.rose" [label]="t('admin.unread')" [value]="o.messages" link="/admin/messages" /></div>
      <section class="card stack" style="--gap:20px"><div class="row between"><h2>{{ t('admin.progress') }}</h2><div class="row" role="group" [attr.aria-label]="t('admin.period')" style="--gap:6px">@for (p of periods; track p) { <button type="button" class="chip" [attr.aria-pressed]="p === period()" (click)="choose(p)">{{ t('period.' + p) }}</button> }</div></div>
        <div class="metrics" role="group" [attr.aria-label]="t('admin.metrics')">@for (m of tiles(); track m.key) { <button type="button" [attr.aria-pressed]="m.key === metric()" (click)="metric.set(m.key)"><span>{{ t('metric.' + m.key) }}</span><strong class="num">{{ m.value }}</strong><small>{{ m.change }}</small></button> }</div>
        <gm-chart [points]="points()" [short]="short" [name]="t('metric.' + metric())" />
        <details><summary>{{ t('admin.table') }}<gm-icon name="next" /></summary><div class="scroll-x"><table class="data"><thead><tr><th scope="col">{{ t('admin.date') }}</th>@for (m of metrics; track m) { <th scope="col">{{ t('metric.' + m) }}</th> }</tr></thead><tbody>@for (p of rows(); track p.at) { <tr><th scope="row">{{ p.label }}</th>@for (v of p.values; track $index) { <td class="num">{{ v }}</td> }</tr> }</tbody></table></div></details></section>
      <div class="split"><section class="card stack"><div class="row between"><h2>{{ t('settings.categories') }}</h2><a class="link small" routerLink="/admin/categories">{{ t('admin.manage') }}</a></div>@if (categories().length) { <gm-ranks [rows]="categories()" /> } @else { <p class="muted">{{ t('admin.nothingYet') }}</p> }</section>
        <section class="card stack"><h2>{{ t('admin.regions') }}</h2>@if (regions().length) { <gm-ranks [rows]="regions()" /> } @else { <p class="muted">{{ t('admin.noOnline') }}</p> }</section></div>
      <div class="split"><section class="card stack" style="--gap:8px"><h2>{{ t('admin.top') }}</h2>@for (a of o.top; track a.id) { <a class="line" style="text-decoration:none" [routerLink]="['/annonces', a.id]"><strong style="overflow-wrap:anywhere"><bdi>{{ a.title }}</bdi></strong><span class="small muted" style="text-align:end">{{ t('admin.topCounts', { views: a.views, contacts: a.contacts }) }}</span></a> } @empty { <p class="muted">{{ t('admin.noOnline') }}</p> }</section>
        <section class="card stack" style="--gap:8px"><h2>{{ t('admin.states') }}</h2>@for (s of o.states; track s.state) { <a class="line" style="text-decoration:none" routerLink="/admin/annonces" [queryParams]="{ etat: s.state }"><gm-state [state]="s.state" /><strong class="num">{{ s.count }}</strong></a> } @empty { <p class="muted">{{ t('admin.noAd') }}</p> }</section></div>
      <section class="card stack" style="--gap:8px"><h2>{{ t('admin.activity') }}</h2>@for (e of o.activity; track $index) { <a class="line" style="text-decoration:none" routerLink="/admin/annonces" [queryParams]="{ q: e.number }"><span style="overflow-wrap:anywhere"><strong>{{ t('history.' + e.action) }}</strong> : <bdi>{{ e.title }}</bdi><br /><span class="small muted">{{ e.by }}</span></span><span class="small muted" style="flex:none">{{ market.moment(e.at) }}</span></a> } @empty { <p class="muted">{{ t('admin.noAd') }}</p> }</section> }`,
})
export class AdminHome extends Page {
  protected readonly metrics = METRICS;
  protected readonly periods = PERIODS;
  protected readonly period = signal<StatsPeriod>('month');
  protected readonly metric = signal<AdMetric>('cashed');
  protected readonly load = new Load(() => this.api.get<AdminMarketOverview>('/market/admin/overview', { period: this.period() }));

  protected choose(p: StatsPeriod) {
    this.period.set(p);
    void this.load.run();
  }

  private write(metric: AdMetric, n: number) {
    return metric === 'cashed' ? this.market.money(n) : this.market.count(n);
  }
  /** `AAAA-MM` ou `AAAA-MM-JJ`. */
  private at(at: string) {
    return at.length === 7 ? this.market.month(at) : this.market.shortDay(at);
  }
  protected readonly short = (n: number) => (this.metric() === 'cashed' ? this.market.short(n) : this.market.count(n));

  protected readonly tiles = computed(() => {
    const o = this.load.data();
    return o ? METRICS.map((key) => ({ key, value: this.write(key, o.totals[key].now), change: this.change(o.totals[key], key) })) : [];
  });
  /** Sans rien avant, un pourcentage n'a pas de sens : il n'est pas écrit. */
  private change({ now, before }: { now: number; before: number }, key: AdMetric) {
    if (!before) return this.t('admin.noBefore');
    const percent = Math.round(((now - before) / before) * 100);
    return this.t('admin.change', { sign: percent > 0 ? '+' : '', percent, before: this.write(key, before) });
  }

  protected readonly points = computed<ChartPoint[]>(() => (this.load.data()?.points ?? []).map((p) => ({ label: this.at(p.at), value: p[this.metric()], text: this.write(this.metric(), p[this.metric()]) })));
  protected readonly rows = computed(() => (this.load.data()?.points ?? []).map((p) => ({ at: p.at, label: this.at(p.at), values: METRICS.map((m) => this.write(m, p[m])) })).reverse());

  /** Le classement suit le chiffre choisi ; un vendeur n'appartient pas à une catégorie, on montre alors ses annonces. */
  protected readonly categories = computed<RankRow[]>(() => {
    const metric = this.metric() === 'sellers' ? 'ads' : (this.metric() as Exclude<AdMetric, 'sellers'>);
    return (this.load.data()?.categories ?? [])
      .filter((c) => c.online || c.cashed || c.ads || c.views || c.contacts)
      .map((c) => ({ id: c.code, label: this.market.label(c), value: c[metric], text: this.write(metric, c[metric]), sub: this.t('admin.categoryCounts', { online: c.online, ads: c.ads, views: c.views, contacts: c.contacts }) }))
      .sort((a, b) => b.value - a.value);
  });
  protected readonly regions = computed<RankRow[]>(() => (this.load.data()?.regions ?? []).map((r) => ({ id: r.region, label: this.market.region(r.region), sub: '', value: r.online, text: this.market.count(r.online) })));
}
