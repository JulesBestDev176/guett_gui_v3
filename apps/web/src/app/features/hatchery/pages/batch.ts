import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import type { Incubator } from '@guettgui/contracts';
import { Art, AuditMeta, ForecastChip, Icon, PageHeader, StateView, type IconName } from '../../../shared/ui';
import { diffDays } from '@guettgui/domain';
import { batchQuery, breedsQuery } from '../data-access/hatchery';

/** Maquette « Chargement » : jour, frise Chargé → Mirage → Éclosion → Fin, poussins attendus, actions. */
@Component({
  selector: 'gg-batch',
  imports: [Art, AuditMeta, ForecastChip, Icon, LabelPipe, PageHeader, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.batch.title', { n: (q.data()?.number ?? '') })" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        <section class="hero">
          <span class="hero-tag">{{ b.status === 'CLOSED' ? tr('pages.batch.closed') : tr('pages.batch.day', { n: b.day }) }}</span>
          <gg-art [name]="b.hatched ? 'chicks' : 'eggs'" [size]="b.hatched ? 72 : 76" class="hero-art" />
          @if (b.hatched) { <p class="hero-value">{{ alive() }} <small>{{ tr('common.chicksWord', { count: alive() }) }}</small></p> }
          @else { <p class="hero-value">{{ b.present }} <small>{{ tr('common.eggsWord', { count: b.present }) }}</small></p> }
          <p class="hero-sub">{{ breed(b.breedId) }}, {{ b.incubatorName }}</p>
        </section>

        <ol class="relative m-0 mt-4 grid list-none grid-cols-4 p-0" [attr.aria-label]="tr('common.steps')">
          <span class="absolute start-[12.5%] end-[12.5%] top-[20px] border-t-2 border-dotted border-[#93d9ac]" aria-hidden="true"></span>
          @for (s of steps(); track s.label) {
            <li class="relative flex flex-col items-center text-center">
              <span class="egg-shape flex h-[42px] w-[35px] items-center justify-center" [class]="s.state === 'done' ? 'bg-deep text-white' : s.state === 'now' ? 'bg-now text-now-ink' : 'border-[1.5px] border-line-strong bg-white text-text'">
                <gg-icon [name]="s.state === 'done' ? 'check' : s.icon" [size]="17" [stroke]="s.state === 'done' ? 2.4 : 1.8" />
              </span>
              <span class="mt-1.5 text-[13.5px] font-semibold">{{ s.label }}@if (s.state === 'done') {<span class="sr-only"> {{ tr('pages.batch.stepDone') }}</span>} @else if (s.state === 'now') {<span class="sr-only"> {{ tr('pages.batch.stepTodo') }}</span>}</span>
              <span class="tnum text-[13px] text-text">{{ fmt.day(s.date, { relative: false }) }}</span>
            </li>
          }
        </ol>

        @if (b.status !== 'CLOSED' && session.canWrite()) {
          <div class="actions">
            @if (b.present) {
              <a [routerLink]="['retrait']" class="action"><span class="tile"><gg-icon name="trash" [size]="21" /></span>{{ tr('common.remove') }}</a>
              <a [routerLink]="['retrait']" [queryParams]="{ mode: 'remplacer' }" class="action"><span class="tile"><gg-icon name="swap" [size]="21" /></span>{{ tr('common.replace') }}</a>
              <a [routerLink]="['eclosions']" class="action"><span class="tile"><gg-icon name="eggCracked" [size]="21" /></span>{{ tr('common.hatching') }}</a>
            }
            @if (canClose()) { <a [routerLink]="['cloture']" class="action"><span class="tile"><gg-icon name="flag" [size]="21" /></span>{{ tr('common.close') }}</a> }
          </div>
        }

        @if (b.expectedChicks; as f) {
          <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash">
            <span class="tile"><gg-art name="chick" [size]="30" /></span>
            <span class="flex-1"><span class="block text-[14px] text-text">{{ tr('pages.batch.expected') }}</span><b class="tnum text-[20px]">≈ {{ f.value }}</b><span class="block text-[13px] text-text">{{ 'reliability' | label: f.reliability }}</span></span>
            <gg-forecast />
          </div>
        } @else if (b.hatched) {
          <dl class="facts"><div><dt>{{ tr('pages.batch.hatchedAlive') }}</dt><dd>{{ alive() }}</dd></div><div><dt>{{ tr('pages.batch.alreadyOut') }}</dt><dd>{{ b.transferred }}</dd></div><div><dt>{{ tr('common.toTransfer') }}</dt><dd>{{ b.readyToTransfer }}</dd></div></dl>
        }

        @if (b.status === 'CLOSED') { <a [routerLink]="['bilan']" class="btn btn-soft mt-3 w-full"><gg-icon name="chart" [size]="20" />{{ tr('common.seeReport') }}</a> }

        <h2 class="section-title">{{ tr('pages.batch.loadedEggs') }}</h2>
        <div class="card-flush">
          @for (s of b.sources; track s.collectionId) {
            <div class="row"><span class="tile"><gg-art name="egg" [size]="26" /></span><span class="row-main"><span class="row-title block">{{ fmt.day(s.collectionDate, { relative: false }) }}, {{ s.lotCode }}</span><span class="row-sub block tnum">{{ tr('pages.batch.eggAges', { collectionDate: sourceAge(s.collectionDate), collectionDate2: incubatorAge(s.collectionDate) }) }}</span></span><span class="tnum font-semibold">{{ s.quantity }}</span></div>
          }
        </div>

        @if (b.candlings.length || b.removals.length || b.hatches.length) {
          <h2 class="section-title">{{ tr('pages.batch.followUp') }}</h2>
          <div class="card-flush">
            @for (c of b.candlings; track c.id) { <div class="row"><span class="tile"><gg-icon name="candle" [size]="21" /></span><span class="row-main font-semibold">{{ tr('pages.batch.fertileOf', { fertile: c.fertile, examined: c.examined }) }}<span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(c.date), name: c.by.name }) }}</span></span></div> }
            @for (r of b.removals; track r.id) { <div class="row"><span class="tile"><gg-icon name="trash" [size]="21" /></span><span class="row-main font-semibold">{{ tr('pages.batch.removed', { quantity: r.quantity, reason: 'removal' | label: r.reason }) }}<span class="row-sub block">{{ tr('pages.batch.dayBy', { n: r.day, name: r.by.name }) }}</span></span></div> }
            @for (h of b.hatches; track h.id) { <div class="row"><span class="tile"><gg-icon name="eggCracked" [size]="21" /></span><span class="row-main font-semibold">{{ tr('pages.batch.hatched', { weak: h.alive + h.weak, deadAtHatch: h.deadAtHatch ? tr('pages.batch.deadPart', { deadAtHatch: h.deadAtHatch }) : '' }) }}<span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(h.date), name: h.by.name }) }}</span></span></div> }
          </div>
        }

        @if (lastTurning(); as turned) { <p class="mt-4 px-1 text-[13.5px] text-text">{{ turned }}</p> }
        <gg-audit-meta [meta]="b.meta" [verb]="tr('common.loaded')" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (q.data(); as b) {
      @if (session.canWrite() && b.status !== 'CLOSED') {
        @if (!b.candlings.length && !b.hatched && fmt.today() >= b.calendar.candlingOn) { <div class="bottom-bar"><a [routerLink]="['mirage']" class="btn btn-primary">{{ tr('pages.batch.candle') }}</a></div> }
        @else if (b.readyToTransfer > 0) { <div class="bottom-bar"><a routerLink="/sorties/nouvelle" [queryParams]="{ batch: b.id }" class="btn btn-primary">{{ tr('pages.batch.transfer', { count: b.readyToTransfer }) }}</a></div> }
        @else if (!b.candlings.length && !b.hatched) { <p class="hint px-6 text-center">{{ tr('common.candlingFrom', { date: fmt.day(b.calendar.candlingOn, { relative: false }) }) }}</p> }
      }
    }
  `,
})
export class BatchPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  private readonly breeds = breedsQuery();
  private readonly inc = query<Incubator>(() => ['incubator', this.q.data()?.incubatorId], () => (this.q.data() ? `/incubators/${this.q.data()!.incubatorId}` : null));

  protected readonly alive = computed(() => (this.q.data()?.hatches ?? []).reduce((a, h) => a + h.alive + h.weak, 0));
  protected readonly canClose = computed(() => { const b = this.q.data(); return !!b && b.readyToTransfer === 0 && (b.hatched > 0 || this.fmt.today() >= b.calendar.closeOn); });

  protected readonly steps = computed(() => {
    const b = this.q.data();
    if (!b) return [];
    const t = this.fmt.today();
    const st = (done: boolean, date: string): 'done' | 'now' | 'todo' => (done ? 'done' : date <= t ? 'now' : 'todo');
    return [
      { label: tr('common.loaded'), icon: 'incubator' as IconName, date: b.calendar.loadedOn, state: 'done' as const },
      { label: tr('common.candling'), icon: 'candle' as IconName, date: b.calendar.candlingOn, state: st(b.candlings.length > 0, b.calendar.candlingOn) },
      { label: tr('common.hatching'), icon: 'eggCracked' as IconName, date: b.calendar.hatchStartOn, state: st(b.hatched > 0, b.calendar.hatchStartOn) },
      { label: tr('common.closing'), icon: 'flag' as IconName, date: b.calendar.closeOn, state: st(b.status === 'CLOSED', b.calendar.closeOn) },
    ];
  });

  protected readonly lastTurning = computed(() => {
    const i = this.inc.data();
    const done = i?.turningToday.filter((t) => t.done).at(-1);
    return done?.doneBy ? tr('pages.batch.turnedBy', { name: done.doneBy.name, time: done.doneAt ? this.fmt.time(done.doneAt) : done.time }) : '';
  });

  /** Âge réel de l'œuf : aujourd'hui − date de ponte. */
  sourceAge(collectionDate: string): number {
    return diffDays(this.fmt.today(), collectionDate);
  }

  /** Âge en couveuse : aujourd'hui − date de mise en couveuse. */
  incubatorAge(collectionDate: string): number {
    const loaded = this.q.data()?.calendar.loadedOn;
    return loaded ? diffDays(this.fmt.today(), loaded) : this.sourceAge(collectionDate);
  }

  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
