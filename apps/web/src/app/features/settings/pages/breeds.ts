import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { Breed } from '@guettgui/contracts';
import { STARTER_BREED_PARAMS } from '@guettgui/domain';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { Art, PageHeader, Sheet, StateView, Stepper, TextField } from '../../../shared/ui';

/** Races créées par l'éleveur, chacune avec son propre calendrier (ADR 0010). */
@Component({
  selector: 'gg-breeds',
  imports: [Art, LabelPipe, PageHeader, Sheet, StateView, Stepper, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="tr('common.breeds')" />
    <div class="page" [class.!pb-40]="session.canWrite()">
      @if (q.data(); as list) {
        @if (!list.length) { <gg-state [title]="tr('common.noBreed')" [message]="tr('pages.breeds.noneHint')" icon="hen" /> }
        <div class="flex flex-col gap-3">
          @for (b of list; track b.id) {
            <button type="button" class="card !p-3.5 text-start" [disabled]="!session.canWrite()" (click)="edit(b)">
              <span class="flex items-center gap-3"><span class="tile"><gg-art name="hen" [size]="30" /></span><b class="flex-1 text-[17px]">{{ b.name }}</b><span class="badge">{{ b.shortCode }}</span></span>
              <span class="mt-3 grid grid-cols-4 gap-1 text-center">
                @for (d of days(b); track d.label) { <span class="rounded-tile bg-tile-2 px-1 py-2"><b class="tnum block text-[17px] text-brand-text">{{ tr('common.dayShort', { n: d.day }) }}</b><span class="block text-[12.5px] text-text">{{ d.label }}</span></span> }
              </span>
            </button>
          }
        </div>
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (session.canWrite()) { <div class="bottom-bar"><button class="btn btn-primary" (click)="edit(null)">{{ tr('pages.breeds.new') }}</button></div> }
    <gg-sheet [(open)]="open" [title]="editing()?.name ?? tr('pages.breeds.new')">
      <gg-text-field [label]="tr('common.name')" icon="hen" [(value)]="name" [maxlength]="80" [hint]="editing() ? null : ('breeding' | label: 'autoCode')" />
      <h3 class="label mt-4">{{ tr('pages.breeds.days') }}</h3>
      <div class="card-flush">
        <div class="row"><span class="row-main row-title">{{ tr('common.candling') }}</span><gg-stepper [(value)]="p.candlingDay" [min]="1" [max]="60" [label]="tr('pages.breeds.candlingDay')" /></div>
        <div class="row"><span class="row-main row-title">{{ tr('pages.breeds.turningEnd') }}</span><gg-stepper [(value)]="p.turningStopDay" [min]="1" [max]="60" [label]="tr('pages.breeds.turningStop')" /></div>
        <div class="row"><span class="row-main row-title">{{ tr('common.hatching') }}</span><gg-stepper [(value)]="p.hatchStartDay" [min]="2" [max]="60" [label]="tr('pages.breeds.hatchDay')" /></div>
        <div class="row"><span class="row-main row-title">{{ tr('common.closing') }}</span><gg-stepper [(value)]="p.closeDay" [min]="2" [max]="70" [label]="tr('pages.breeds.closeDay')" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!name().trim() || save.isPending()" (click)="submit()">{{ tr('common.save') }}</button>
    </gg-sheet>
  `,
})
export class BreedsPage {
  protected readonly tr = tr;
  protected readonly session = inject(Session);
  protected readonly q = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly open = signal(false);
  protected readonly editing = signal<Breed | null>(null);
  protected readonly name = signal('');
  protected readonly p = { candlingDay: signal(7), hatchStartDay: signal(21), turningStopDay: signal(18), closeDay: signal(24) };
  protected readonly save = command((api, x: { id: string | null; body: object; version?: number }) => (x.id ? api.patch(`/breeds/${x.id}`, x.body, x.version) : api.post('/breeds', x.body)), { success: () => tr('pages.breeds.done') });

  protected days(b: Breed) {
    return [{ label: tr('common.candling'), day: b.params.candlingDay }, { label: tr('pages.breeds.turn'), day: b.params.turningStopDay }, { label: tr('common.hatching'), day: b.params.hatchStartDay }, { label: tr('common.closing'), day: b.params.closeDay }];
  }

  edit(b: Breed | null) {
    this.editing.set(b);
    this.name.set(b?.name ?? '');
    const params = b?.params ?? { ...STARTER_BREED_PARAMS, maturityDays: 180 };
    this.p.candlingDay.set(params.candlingDay);
    this.p.hatchStartDay.set(params.hatchStartDay);
    this.p.turningStopDay.set(params.turningStopDay);
    this.p.closeDay.set(params.closeDay);
    this.open.set(true);
  }

  submit() {
    const b = this.editing();
    const params = { ...(b?.params ?? { ...STARTER_BREED_PARAMS, maturityDays: 180 }), candlingDay: this.p.candlingDay(), hatchStartDay: this.p.hatchStartDay(), turningStopDay: this.p.turningStopDay(), closeDay: this.p.closeDay() };
    this.save.mutate({ id: b?.id ?? null, body: { name: this.name().trim(), params }, version: b?.meta.version }, { onSuccess: () => this.open.set(false) });
  }
}
