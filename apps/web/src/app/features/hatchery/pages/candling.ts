import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { IncubationBatch } from '@guettgui/contracts';
import { placesFreedByCandling, type LocalDate } from '@guettgui/domain';
import { Outbox } from '../../../core/offline/outbox';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { DateField, Icon, PageHeader, StateView, Stepper, type IconName } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';
import { tr } from '../../../core/i18n/i18n';

/** Maquette « Mirage » : quatre compteurs, total qui doit tomber juste, fécondité et places libérées. */
@Component({
  selector: 'gg-candling',
  imports: [DateField, Icon, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.candling.title', { n: (q.data()?.number ?? '') })" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        @if (fmt.today() < b.calendar.candlingOn) {
          <p class="alert alert-info">{{ tr('common.candlingFrom', { date: fmt.day(b.calendar.candlingOn, { relative: false }) }) }}</p>
        }
        <div class="card-flush">
          @for (r of rows; track r.key) {
            <div class="row">
              <span class="tile"><gg-icon [name]="r.icon" [size]="22" /></span>
              <span class="row-main"><span class="row-title block">{{ r.label }}</span><span class="row-sub block">{{ r.hint }}</span></span>
              <gg-stepper [value]="counts()[r.key]" (valueChange)="set(r.key, $event)" [max]="b.present" [label]="r.label" />
            </div>
          }
        </div>
        <div class="mt-3 flex items-center justify-between rounded-[18px] px-4 py-3" [class]="total() === b.present ? 'bg-brand-tint-2' : 'bg-bad-tint'">
          <span class="font-semibold" [class.text-bad]="total() !== b.present" [class.text-deep]="total() === b.present">{{ total() === b.present ? tr('common.countOk') : tr('common.mustTotal', { present: b.present }) }}</span>
          <span class="tnum font-bold" [class.text-bad]="total() !== b.present" [class.text-deep]="total() === b.present">{{ total() }} / {{ b.present }}</span>
        </div>
        @if (total() === b.present && total() > 0) {
          <dl class="facts">
            <div><dt>{{ tr('common.fertility') }}</dt><dd>{{ fmt.percent(counts().fertile / total()) }}</dd></div>
            <div><dt>{{ tr('pages.candling.freedPlaces') }}</dt><dd>+{{ freed() }}</dd></div>
          </dl>
        }
        @if (canCandle()) { <gg-date-field class="mt-3" [label]="tr('pages.candling.date')" [(value)]="date" [min]="b.calendar.candlingOn" [max]="fmt.today()" /> }
        @if (counts().doubtful > 0) { <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />{{ tr('pages.candling.doubtfulHint') }}</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!canCandle() || total() !== (q.data()?.present ?? -1) || save.isPending() || save.isSuccess()" (click)="submit()">{{ tr('pages.candling.submit') }}</button></div>
  `,
})
export class CandlingPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  protected readonly canCandle = computed(() => {
    const batch = this.q.data();
    return !!batch && this.fmt.today() >= batch.calendar.candlingOn;
  });
  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly rows: Array<{ key: 'fertile' | 'clear' | 'dead' | 'doubtful'; label: string; hint: string; icon: IconName }> = [
    { key: 'fertile', label: tr('pages.candling.fertile'), hint: tr('pages.candling.fertileHint'), icon: 'eggFertile' },
    { key: 'clear', label: tr('pages.candling.clear'), hint: tr('pages.candling.clearHint'), icon: 'egg' },
    { key: 'dead', label: tr('common.dead'), hint: tr('pages.candling.deadHint'), icon: 'eggDead' },
    { key: 'doubtful', label: tr('pages.candling.doubtful'), hint: tr('pages.candling.doubtfulNote'), icon: 'eggDoubt' },
  ];
  protected readonly counts = signal({ fertile: 0, clear: 0, dead: 0, doubtful: 0 });
  protected readonly total = computed(() => Object.values(this.counts()).reduce((a, b) => a + b, 0));
  protected readonly freed = computed(() => placesFreedByCandling({ examined: this.total(), ...this.counts() }));
  protected readonly save = command((_api, body: unknown) => this.outbox.send<IncubationBatch & { freed: number }>(`/batches/${this.id()}/candlings`, body, tr('common.candling')), {
    success: (r) => r.queued ? tr('pages.candling.queued') : tr('pages.candling.done', { freed: r.result.freed }),
  });

  constructor() {
    effect(() => {
      const b = this.q.data();
      if (b && this.total() === 0) this.counts.set({ fertile: b.present, clear: 0, dead: 0, doubtful: 0 });
    });
  }

  set(k: 'fertile' | 'clear' | 'dead' | 'doubtful', v: number) {
    this.counts.update((c) => ({ ...c, [k]: v }));
  }

  submit() {
    if (!this.canCandle()) return;
    this.save.mutate({ date: this.date(), examined: this.total(), ...this.counts() }, { onSuccess: () => void this.router.navigate(['/chargements', this.id()], { replaceUrl: true }) });
  }
}
