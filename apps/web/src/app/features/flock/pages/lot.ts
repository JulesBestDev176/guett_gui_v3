import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Housing, RearingLot } from '@guettgui/contracts';
import { diffDays, type LocalDate } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, AuditMeta, DateField, Icon, PageHeader, RateView, Sheet, StateView, Stepper, TextField, type IconName } from '../../../shared/ui';
import { serverText } from '../../../core/i18n/server-text';

type Action = 'move' | 'adjust' | 'split' | 'promote' | 'weigh' | null;

const EVENT_ICONS: Record<string, IconName> = {
  TRANSFER_IN: 'chick', DEATH: 'minus', SALE: 'tag', CULL: 'minus', SPLIT_OUT: 'users', SPLIT_IN: 'users', PROMOTION: 'hen', VACCINATION: 'syringe', MOVE: 'house', ADJUSTMENT: 'edit',
};

@Component({
  selector: 'gg-lot',
  imports: [Art, AuditMeta, DateField, Icon, LabelPipe, PageHeader, RateView, RouterLink, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? tr('common.lot')" backTo="/lots" />
    <div class="page">
      @if (q.data(); as l) {
        <section class="hero">
          @if (l.reserved && l.reserved >= l.current) { <span class="hero-tag">{{ tr('pages.lot.allReserved') }}</span> }
          @else if (l.healthAlert) { <span class="hero-tag hero-tag-late">{{ tr('common.watch') }}</span> }
          <gg-art [name]="l.ageDays < 60 ? 'chicks' : 'hens'" [size]="72" class="hero-art" />
          <p class="hero-value">{{ l.current }} <small>{{ tr('common.birdsWord', { count: l.current }) }}</small></p>
          <p class="hero-sub">{{ tr('pages.lot.ageHousing', { ageDays: l.ageDays, housingName: l.housingName ?? tr('common.noHousing') }) }}</p>
        </section>

        @if (session.canWrite() && l.status === 'ACTIVE') {
          <div class="actions">
            <a routerLink="/lots/deces" [queryParams]="{ lot: l.id }" class="action"><span class="tile"><gg-icon name="minus" [size]="21" /></span>{{ tr('common.death') }}</a>
            <button type="button" class="action" (click)="open('weigh')"><span class="tile"><gg-icon name="scale" [size]="21" /></span>{{ tr('pages.lot.weigh') }}</button>
            <button type="button" class="action" (click)="open('move')"><span class="tile"><gg-icon name="house" [size]="21" /></span>{{ tr('pages.lot.move') }}</button>
            <a routerLink="/sante/episodes/nouveau" [queryParams]="{ lot: l.id }" class="action"><span class="tile"><gg-icon name="heart" [size]="21" /></span>{{ tr('common.problem') }}</a>
          </div>
        }
        <dl class="facts">
          <div><dt>{{ tr('pages.lot.start') }}</dt><dd>{{ l.initial }}</dd></div>
          <div><dt>{{ tr('common.dead') }}</dt><dd>{{ l.deaths }}</dd></div>
          <div><dt>{{ tr('pages.lot.sold') }}</dt><dd>{{ l.sold }}</dd></div>
          <div><dt>{{ tr('common.reserved') }}</dt><dd>{{ l.reserved }}</dd></div>
        </dl>
        @if (l.healthAlert) { <a routerLink="/sante/episodes/nouveau" [queryParams]="{ lot: l.id }" class="alert alert-bad mt-3"><gg-icon name="warning" [size]="20" />{{ tr('pages.lot.highDeaths') }}</a> }

        @if (weights().length) {
          <h2 class="section-title">{{ tr('pages.lot.averageWeight') }}</h2>
          <div class="card !px-3 !pb-2">
            <svg viewBox="0 0 320 130" class="block w-full" role="img" [attr.aria-label]="weightSummary()">
              <polygon [attr.points]="curve().area" fill="var(--color-brand-tint-2)" />
              <polyline [attr.points]="curve().line" fill="none" stroke="var(--color-deep)" stroke-width="2" stroke-linejoin="round" />
              <line x1="10" y1="106" x2="310" y2="106" stroke="var(--color-line-strong)" />
              @for (w of curve().dots; track w.id) {
                <circle [attr.cx]="w.x" [attr.cy]="w.y" r="4.5" fill="var(--color-deep)" stroke="#fff" stroke-width="2" />
                @if (w.shown) {
                  <text [attr.x]="w.x" [attr.y]="w.y - 11" [attr.text-anchor]="w.anchor" font-size="13" font-weight="700" fill="var(--color-ink)">{{ tr('pages.lot.grams', { grams: fmt.number(w.grams) }) }}</text>
                  <text [attr.x]="w.x" y="123" [attr.text-anchor]="w.anchor" font-size="12" fill="var(--color-text)">{{ tr('pages.lot.ageDays', { age: w.age }) }}</text>
                }
              }
            </svg>
          </div>
        }

        <h2 class="section-title">{{ tr('pages.lot.details') }}</h2>
        <div class="card">
          <dl class="dl">
            <dt>{{ tr('pages.lot.hatchedOn') }}</dt><dd>{{ fmt.day(l.hatchedOn, { relative: false }) }}</dd>
            @if (l.bracketLabel) { <dt>{{ tr('pages.lot.bracket') }}</dt><dd>{{ serverText(l.bracketLabel) }}</dd> }
            <dt>{{ tr('pages.lot.mortality') }}</dt><dd><gg-rate [rate]="l.mortality" /></dd>
          </dl>
          @for (o of l.origins; track o.batchId) {
            <a [routerLink]="['/chargements', o.batchId]" class="mt-1 flex min-h-11 items-center justify-between gap-2">
              <span class="font-semibold text-link">{{ tr('pages.lot.batch', { batchCode: o.batchCode }) }}</span>
              <span class="tnum text-text">{{ tr('pages.lot.chicks', { count: o.quantity, quantity: fmt.number(o.quantity) }) }}</span>
            </a>
          }
        </div>
        <h2 class="section-title">{{ tr('common.history') }}</h2>
        <div class="card-flush">
          @for (e of l.events; track e.id) {
            <div class="row">
              <span class="tile"><gg-icon [name]="eventIcon(e.type)" [size]="21" /></span>
              <span class="row-main"><span class="row-title block">{{ 'lotEvent' | label: e.type }}{{ e.detail ? ', ' + serverText(e.detail) : '' }}</span><span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(e.date), name: e.by.name }) }}</span></span>
              @if (e.quantity) { <b class="tnum" [class.text-bad]="['DEATH', 'SALE', 'CULL', 'SPLIT_OUT', 'PROMOTION'].includes(e.type)">{{ ['DEATH', 'SALE', 'CULL', 'SPLIT_OUT', 'PROMOTION'].includes(e.type) ? '−' : e.type === 'VACCINATION' ? '' : '+' }}{{ e.quantity }}</b> }
            </div>
          }
        </div>
        @if (session.canWrite() && l.status === 'ACTIVE') {
          <div class="card-flush mt-3">
            @for (m of more; track m.action) {
              <button type="button" class="row w-full text-start" (click)="open(m.action)">
                <span class="tile"><gg-icon [name]="m.icon" [size]="21" /></span>
                <span class="row-main"><span class="row-title block">{{ m.label }}</span><span class="row-sub block">{{ m.hint }}</span></span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </button>
            }
          </div>
        }
        <gg-audit-meta [meta]="l.meta" />
      } @else if (q.isError()) {
        <gg-state kind="error" [message]="q.error()?.message ?? ''">
          <button retry type="button" class="btn btn-outline" (click)="q.refetch()">{{ tr('common.retry') }}</button>
        </gg-state>
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [open]="action() !== null" (openChange)="!$event && action.set(null)" [title]="titles[action() ?? 'move']">
      @switch (action()) {
        @case ('move') {
          <div class="flex flex-col gap-2">
            @for (h of housings.data(); track h.id) {
              <button type="button" role="radio" class="choice" [attr.aria-checked]="housingId() === h.id" [disabled]="h.id === q.data()?.housingId || h.free < (q.data()?.current ?? 0)" (click)="housingId.set(h.id)"><b>{{ h.name }}</b><span class="hint">{{ tr('common.freePlaces', { free: h.free }) }}</span></button>
            }
          </div>
          <gg-date-field class="mt-3" [label]="tr('pages.lot.movedOn')" [(value)]="date" [min]="q.data()?.hatchedOn ?? null" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!housingId()" (click)="run('move', { housingId: housingId() })">{{ tr('pages.lot.move') }}</button>
        }
        @case ('adjust') {
          <p class="hint mb-3">{{ tr('pages.lot.adjustHint') }}</p>
          <div class="flex justify-center"><gg-stepper size="lg" [(value)]="realCount" [label]="tr('pages.lot.counted')" /></div>
          <p class="mt-2 text-center text-text">{{ tr('pages.lot.gap', { current: realCount() - (q.data()?.current ?? 0) }) }}</p>
          <gg-text-field class="mt-3" [label]="tr('common.reason')" [hint]="tr('pages.lot.adjustExample')" [(value)]="reason" />
          <gg-date-field class="mt-3" [label]="tr('pages.lot.countedOn')" [(value)]="date" [min]="q.data()?.hatchedOn ?? null" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="realCount() === q.data()?.current || reason.trim().length < 3" (click)="run('adjust', { delta: realCount() - (q.data()?.current ?? 0), reason: reason.trim() })">{{ tr('common.correct') }}</button>
        }
        @case ('split') {
          <div class="card-flush">
            <div class="row"><span class="row-main row-title">{{ tr('common.roosters') }}</span><gg-stepper [(value)]="males" [max]="q.data()?.current ?? 0" [label]="tr('common.roosters')" /></div>
            <div class="row"><span class="row-main row-title">{{ tr('common.hens') }}</span><gg-stepper [(value)]="females" [max]="q.data()?.current ?? 0" [label]="tr('common.hens')" /></div>
          </div>
          <gg-date-field class="mt-3" [label]="tr('common.date')" [(value)]="date" [min]="q.data()?.hatchedOn ?? null" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!males() && !females()" (click)="run('split', { males: males(), females: females() })">{{ tr('pages.lot.separate') }}</button>
        }
        @case ('promote') {
          <p class="hint mb-3">{{ tr('pages.lot.promoteHint') }}</p>
          <div class="card-flush">
            <div class="row"><span class="row-main row-title">{{ tr('common.roosters') }}</span><gg-stepper [(value)]="males" [max]="q.data()?.current ?? 0" [label]="tr('common.roosters')" /></div>
            <div class="row"><span class="row-main row-title">{{ tr('common.hens') }}</span><gg-stepper [(value)]="females" [max]="q.data()?.current ?? 0" [label]="tr('common.hens')" /></div>
          </div>
          <gg-date-field class="mt-3" [label]="tr('common.date')" [(value)]="date" [min]="q.data()?.hatchedOn ?? null" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!males() && !females()" (click)="run('promote', { males: males(), females: females() })">{{ tr('pages.lot.keep', { females: males() + females() }) }}</button>
        }
        @case ('weigh') {
          <div class="card-flush">
            <div class="row"><span class="row-main row-title">{{ tr('pages.lot.weighed') }}</span><gg-stepper [(value)]="sample" [min]="1" [label]="tr('pages.lot.weighed')" /></div>
          </div>
          <gg-text-field class="mt-3" [label]="tr('pages.lot.totalWeight')" [unit]="tr('pages.lot.gramsUnit')" icon="scale" inputmode="numeric" [(value)]="grams" />
          @if (avg() > 0) { <p class="mt-2 text-text">{{ tr('pages.lot.average') }} <b>{{ tr('pages.lot.averageGrams', { avg: avg() }) }}</b></p> }
          <gg-date-field class="mt-3" [label]="tr('pages.lot.weighedOn')" [(value)]="date" [min]="q.data()?.hatchedOn ?? null" [max]="fmt.today()" />
          <button class="btn btn-primary mt-4" [disabled]="!(avg() > 0)" (click)="run('weighings', { sampleSize: sample(), totalGrams: +grams })">{{ tr('common.save') }}</button>
        }
      }
    </gg-sheet>
  `,
})
export class LotPage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<RearingLot>(() => ['rearing-lot', this.id()], () => `/rearing-lots/${this.id()}`);
  protected readonly housings = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly weights = computed(() => (this.q.data()?.events ?? []).flatMap((event) => {
    // Les pesées existantes partagent ce format d’événement dans la démo et dans l’API.
    const match = /^Pesée : (\d+) g en moyenne$/.exec(event.detail ?? '');
    return event.type === 'ADJUSTMENT' && event.quantity === 0 && match
      ? [{ id: event.id, date: event.date, grams: Number(match[1]) }]
      : [];
  }).sort((a, b) => a.date.localeCompare(b.date)));
  /** Courbe du poids : l'âge en abscisse, la première, la dernière et quelques pesées sont écrites. */
  protected readonly curve = computed(() => {
    const born = this.q.data()?.hatchedOn;
    const rows = this.weights().map((w) => ({ ...w, age: born ? diffDays(w.date, born) : 0 }));
    const first = rows[0]?.age ?? 0;
    const span = Math.max(1, (rows.at(-1)?.age ?? 0) - first);
    const max = Math.max(1, ...rows.map((w) => w.grams));
    const step = Math.ceil(rows.length / 5);
    const dots = rows.map((w, i) => {
      const last = i === rows.length - 1;
      return {
        ...w,
        x: rows.length === 1 ? 160 : 18 + ((w.age - first) / span) * 284,
        y: 100 - (w.grams / max) * 72,
        shown: last || (i % step === 0 && rows.length - 1 - i >= step),
        anchor: rows.length === 1 ? 'middle' : i === 0 ? 'start' : last ? 'end' : 'middle',
      };
    });
    const line = dots.map((d) => `${d.x},${d.y}`).join(' ');
    return { dots, line, area: dots.length > 1 ? `${dots[0]!.x},106 ${line} ${dots.at(-1)!.x},106` : '' };
  });
  protected readonly weightSummary = computed(() => tr('pages.lot.weights', { dots: this.curve().dots.map((w) => tr('pages.lot.weightAt', { grams: w.grams, age: w.age })).join(', ') }));
  protected readonly more: Array<{ action: NonNullable<Action>; label: string; hint: string; icon: IconName }> = [
    { action: 'split', label: tr('pages.lot.splitTitle'), hint: tr('pages.lot.splitHint'), icon: 'users' },
    { action: 'promote', label: tr('pages.lot.promoteTitle'), hint: tr('pages.lot.promoteHintShort'), icon: 'hen' },
    { action: 'adjust', label: tr('pages.lot.adjustTitle'), hint: tr('pages.lot.adjustHintShort'), icon: 'edit' },
  ];
  protected readonly date = signal<LocalDate>(this.fmt.today());

  protected eventIcon(type: string): IconName {
    return EVENT_ICONS[type] ?? 'info';
  }
  protected readonly action = signal<Action>(null);
  protected readonly housingId = signal<string | null>(null);
  protected readonly realCount = signal(0);
  protected readonly males = signal(0);
  protected readonly females = signal(0);
  protected readonly sample = signal(5);
  protected grams = '';
  protected reason = '';
  protected readonly titles: Record<NonNullable<Action>, string> = { move: tr('pages.lot.moveTitle'), adjust: tr('pages.lot.adjustTitle'), split: tr('pages.lot.splitSheet'), promote: tr('pages.lot.promoteSheet'), weigh: tr('pages.lot.weighing') };
  avg() {
    return Math.round(Number(this.grams) / this.sample());
  }
  private readonly mutate = command((api, x: { path: string; body: object }) => api.post(`/rearing-lots/${this.id()}/${x.path}`, { date: this.date(), ...x.body }), { success: () => tr('common.saved') });

  open(a: Action) {
    this.realCount.set(this.q.data()?.current ?? 0);
    this.date.set(this.fmt.today());
    this.housingId.set(null);
    this.males.set(0);
    this.females.set(0);
    this.reason = '';
    this.grams = '';
    this.action.set(a);
  }

  run(path: string, body: object) {
    this.mutate.mutate({ path, body }, { onSuccess: () => this.action.set(null) });
  }
}
