import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import type { HealthEpisode } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { TranslocoService } from '@jsverse/transloco';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe, tr } from '../../../core/i18n/i18n';
import { AuditMeta, DateField, Icon, PageHeader, SelectField, Sheet, StateView, TextField, type Option } from '../../../shared/ui';
import { serverText } from '../../../core/i18n/server-text';

@Component({
  selector: 'gg-episode',
  imports: [AuditMeta, DateField, Icon, LabelPipe, PageHeader, SelectField, Sheet, StateView, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data() ? (q.data()!.diagnosis ?? q.data()!.suspicion ?? tr('common.problem')) + ', ' + serverText(q.data()!.target.label) : tr('common.health')" />
    <div class="page">
      @if (q.data(); as e) {
        @if (e.severe && e.status === 'ONGOING') { <p class="alert alert-bad mb-3"><gg-icon name="phone" [size]="20" />{{ tr('pages.episode.severe') }}</p> }
        <section class="hero !min-h-0 !flex-row !items-center !justify-start gap-3.5">
          <span class="tile"><gg-icon [name]="e.status === 'ONGOING' ? 'heart' : 'check'" [size]="22" /></span>
          <span><b class="block text-[18px] leading-tight">{{ e.status === 'ONGOING' ? tr('common.ongoing') : tr('common.finished') }}</b><span class="text-[14px] text-mint">{{ e.endedOn ? tr('pages.episode.between', { date: fmt.day(e.startedOn, { relative: false }), date2: fmt.day(e.endedOn, { relative: false }) }) : tr('pages.episode.since', { date: fmt.day(e.startedOn, { relative: false }) }) }}</span></span>
        </section>
        <h2 class="section-title">{{ tr('common.signs') }}</h2>
        <div class="flex flex-wrap gap-2">@for (s of e.symptoms; track s) { <span class="badge badge-good !text-[14px]">{{ serverText(s) }}</span> }</div>
        <dl class="facts">
          <div><dt>{{ tr('common.dead') }}</dt><dd>{{ e.deaths }}</dd></div>
          <div><dt>{{ e.diagnosis ? tr('pages.episode.diagnosis') : tr('pages.episode.suspected') }}</dt><dd>{{ e.diagnosis ?? e.suspicion ?? tr('pages.episode.unknown') }}</dd></div>
        </dl>
        <h2 class="section-title">{{ tr('pages.episode.treatments') }}</h2>
        <div class="card-flush">
          @for (t of e.treatments; track t.id) {
            <div class="row"><span class="tile"><gg-icon name="syringe" [size]="21" /></span><span class="row-main"><span class="row-title block">{{ t.productName }}</span><span class="row-sub block">{{ tr('pages.episode.treatmentLine', { dose: t.dose, adviceSource: 'advice' | label: t.adviceSource, durationDays: t.durationDays ? tr('pages.episode.daysPart', { durationDays: t.durationDays }) : '', withdrawalDays: t.withdrawalDays ? tr('pages.episode.withdrawalPart', { withdrawalDays: t.withdrawalDays }) : '' }) }}</span><span class="row-sub block">{{ tr('common.dateBy', { date: fmt.day(t.date), name: t.by.name }) }}</span></span></div>
          } @empty { <p class="p-4 text-text">{{ tr('pages.episode.noTreatment') }}</p> }
        </div>
        @if (session.canWrite() && e.status === 'ONGOING') {
          <div class="mt-4 flex flex-col gap-2">
            <button class="btn btn-primary" (click)="open('treat')">{{ tr('pages.episode.recordTreatment') }}</button>
            <button class="btn btn-soft w-full" (click)="open('close')">{{ tr('pages.episode.healed') }}</button>
          </div>
        }
        <gg-audit-meta [meta]="e.meta" [verb]="tr('pages.episode.reported')" />
      } @else { <gg-state kind="loading" /> }
    </div>
    <gg-sheet [open]="sheet() !== null" (openChange)="!$event && sheet.set(null)" [title]="sheetTitle()">
      @if (sheet() === 'treat') {
        <div class="flex flex-col gap-3">
          <gg-text-field [label]="tr('common.product')" icon="syringe" [(value)]="product" />
          <gg-text-field [label]="tr('pages.episode.dose')" [hint]="tr('pages.episode.dosePrescribed')" [(value)]="dose" />
          <gg-select-field [label]="tr('pages.episode.advisedBy')" [options]="sources" [value]="source() ?? ''" (valueChange)="source.set($event)" />
          <div class="grid grid-cols-2 gap-3">
            <gg-text-field [label]="tr('pages.episode.duration')" [unit]="tr('pages.episode.daysUnit')" inputmode="numeric" [(value)]="duration" />
            <gg-text-field [label]="tr('pages.episode.withdrawal')" [unit]="tr('pages.episode.daysUnit')" [hint]="tr('pages.episode.withdrawalHint')" inputmode="numeric" [(value)]="withdrawal" />
          </div>
          <gg-date-field [label]="tr('pages.episode.treatedOn')" [(value)]="date" [min]="q.data()?.startedOn ?? null" [max]="fmt.today()" />
        </div>
        <button class="btn btn-primary mt-4" [disabled]="!product.trim() || !dose.trim() || !source() || act.isPending()" (click)="treat()">{{ tr('common.save') }}</button>
      } @else {
        <gg-date-field [label]="tr('pages.episode.endedOn')" [(value)]="date" [min]="q.data()?.startedOn ?? null" [max]="fmt.today()" />
        <gg-text-field class="mt-3" [label]="tr('pages.episode.diagnosis')" [hint]="tr('pages.episode.diagnosisHint')" [(value)]="diagnosis" />
        <button class="btn btn-primary mt-4" [disabled]="act.isPending()" (click)="close()">{{ tr('pages.episode.closeEpisode') }}</button>
      }
    </gg-sheet>
  `,
})
export class EpisodePage {
  protected readonly tr = tr;
  protected readonly serverText = serverText;
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  private readonly t = inject(TranslocoService);
  readonly id = input.required<string>();
  protected readonly q = query<HealthEpisode>(() => ['episode', this.id()], () => `/health/episodes/${this.id()}`);
  protected readonly sheet = signal<'treat' | 'close' | null>(null);
  protected product = '';
  protected dose = '';
  protected duration = '';
  protected withdrawal = '';
  protected diagnosis = '';
  protected readonly source = signal<string | null>('VETERINARIAN');
  protected readonly sources: Option<string>[] = ['VETERINARIAN', 'PACKAGE_LEAFLET', 'VALIDATED_PROTOCOL', 'INTERNAL_EXPERIENCE'].map((s) => ({ value: s, label: this.t.translate(`advice.${s}`) }));
  protected readonly act = command((api, x: { path: string; body: object }) => api.post(`/health/episodes/${this.id()}/${x.path}`, x.body), { success: () => tr('common.saved') });

  protected readonly date = signal<LocalDate>(this.fmt.today());

  sheetTitle() { return this.sheet() === 'treat' ? tr('pages.episode.recordTreatment') : tr('pages.episode.healed'); }

  open(sheet: 'treat' | 'close') {
    this.date.set(this.fmt.today());
    this.sheet.set(sheet);
  }

  treat() {
    this.act.mutate({ path: 'treatments', body: { date: this.date(), productName: this.product.trim(), dose: this.dose.trim(), adviceSource: this.source(), durationDays: +this.duration || undefined, withdrawalDays: this.withdrawal === '' ? undefined : +this.withdrawal } }, { onSuccess: () => this.sheet.set(null) });
  }
  close() {
    this.act.mutate({ path: 'close', body: { date: this.date(), diagnosis: this.diagnosis.trim() || undefined } }, { onSuccess: () => this.sheet.set(null) });
  }
}
