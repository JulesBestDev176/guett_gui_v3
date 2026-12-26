import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Outbox } from '../../../core/offline/outbox';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Art, DateField, Icon, PageHeader, StateView, Stepper } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';
import { tr } from '../../../core/i18n/i18n';

@Component({
  selector: 'gg-hatch',
  imports: [Art, DateField, Icon, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('pages.hatch.title', { n: (q.data()?.number ?? '') })" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        <gg-date-field [label]="tr('pages.hatch.date')" [(value)]="date" [min]="b.calendar.loadedOn" [max]="fmt.today()" />
        @if (isEarly()) {
          <p class="alert alert-info mt-3 items-center"><gg-icon name="clock" [size]="18" /><span>{{ tr('pages.hatch.early') }}</span></p>
        }

        <div class="mt-6">
          <gg-stepper size="lg" [(value)]="alive" [max]="b.present - weak() - dead()" [label]="tr('pages.hatch.healthy')" />
        </div>
        <div class="card-flush mt-5">
          <div class="row"><span class="tile"><gg-art name="chick" [size]="30" /></span><span class="row-main"><span class="row-title block">{{ tr('pages.hatch.weak') }}</span><span class="row-sub block">{{ tr('pages.hatch.weakHint') }}</span></span><gg-stepper [(value)]="weak" [max]="b.present - alive() - dead()" [label]="tr('pages.hatch.weakChicks')" /></div>
          <div class="row"><span class="tile"><gg-icon name="eggDead" [size]="22" /></span><span class="row-main"><span class="row-title block">{{ tr('pages.hatch.dead') }}</span></span><gg-stepper [(value)]="dead" [max]="b.present - alive() - weak()" [label]="tr('pages.hatch.dead')" /></div>
        </div>
        <p class="hint mt-3 px-1">{{ tr('pages.hatch.staying', { count: b.present - total() }) }}</p>
        @if (total() > b.present) { <p class="alert alert-bad mt-3">{{ tr('pages.hatch.tooMany', { present: b.present }) }}</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!total() || total() > (q.data()?.present ?? 0) || !date() || save.isPending() || save.isSuccess()" (click)="submit()">{{ tr('pages.hatch.submit', { count: alive() + weak() }) }}</button></div>
  `,
})
export class HatchPage {
  protected readonly tr = tr;
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  protected readonly date = signal(this.fmt.today());
  protected readonly alive = signal(0);
  protected readonly weak = signal(0);
  protected readonly dead = signal(0);
  protected readonly total = computed(() => this.alive() + this.weak() + this.dead());
  protected readonly isEarly = computed(() => {
    const b = this.q.data();
    return !!b && this.date() < b.calendar.hatchStartOn;
  });
  protected readonly save = command((_api, body: unknown) => this.outbox.send(`/batches/${this.id()}/hatches`, body, tr('common.hatching')), { success: (result) => result.queued ? tr('common.queuedWrite') : tr('pages.hatch.done', { weak: this.alive() + this.weak() }) });

  submit() {
    this.save.mutate({ date: this.date(), alive: this.alive(), weak: this.weak(), deadAtHatch: this.dead() }, { onSuccess: () => void this.router.navigate(['/chargements', this.id()], { replaceUrl: true }) });
  }
}
