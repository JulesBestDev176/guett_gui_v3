import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { IncubationBatch } from '@guettgui/contracts';
import { placesFreedByCandling } from '@guettgui/domain';
import { Outbox } from '../../../core/offline/outbox';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { Icon, PageHeader, StateView, Stepper, type IconName } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';

/** Maquette « Mirage » : quatre compteurs, total qui doit tomber juste, fécondité et places libérées. */
@Component({
  selector: 'gg-candling',
  imports: [Icon, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Mirage · n° ' + (q.data()?.number ?? '')" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        @if (fmt.today() < b.calendar.candlingOn) {
          <p class="alert alert-info">Mirage possible à partir du {{ fmt.day(b.calendar.candlingOn, { relative: false }) }}</p>
        }
        <div class="card-flush">
          @for (r of rows; track r.key) {
            <div class="row">
              <span class="row-icon"><gg-icon [name]="r.icon" /></span>
              <span class="row-main"><span class="row-title block">{{ r.label }}</span><span class="row-sub block">{{ r.hint }}</span></span>
              <gg-stepper [value]="counts()[r.key]" (valueChange)="set(r.key, $event)" [max]="b.present" [label]="r.label" />
            </div>
          }
        </div>
        <div class="card mt-3 flex items-center justify-between" [class.!border-bad]="total() !== b.present" [class.!bg-bad-tint]="total() !== b.present">
          <span class="text-[15px]" [class.text-bad]="total() !== b.present">{{ total() === b.present ? 'Le compte est bon' : 'Le total doit faire ' + b.present }}</span>
          <span class="tnum text-[22px] font-semibold" [class.text-bad]="total() !== b.present" [class.text-good]="total() === b.present">{{ total() }} / {{ b.present }}</span>
        </div>
        @if (total() === b.present && total() > 0) {
          <div class="mt-3 grid grid-cols-2 gap-3">
            <div class="kpi"><span class="kpi-label">Fécondité</span><span class="kpi-value">{{ fmt.percent(counts().fertile / total()) }}</span><span class="text-[13px] text-detail">{{ counts().fertile }}/{{ total() }}</span></div>
            <div class="kpi"><span class="kpi-label">Places libérées</span><span class="kpi-value text-good">+{{ freed() }}</span><span class="text-[13px] text-detail">clairs et morts retirés</span></div>
          </div>
        }
        @if (counts().doubtful > 0) { <p class="alert alert-info mt-3"><gg-icon name="info" [size]="20" />Les douteux restent en couveuse ; vous pourrez les retirer plus tard.</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!canCandle() || total() !== (q.data()?.present ?? -1) || save.isPending() || save.isSuccess()" (click)="submit()">Enregistrer</button></div>
  `,
})
export class CandlingPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  protected readonly canCandle = computed(() => {
    const batch = this.q.data();
    return !!batch && this.fmt.today() >= batch.calendar.candlingOn;
  });
  protected readonly rows: Array<{ key: 'fertile' | 'clear' | 'dead' | 'doubtful'; label: string; hint: string; icon: IconName }> = [
    { key: 'fertile', label: 'Fécondés', hint: 'Veines visibles', icon: 'eggFertile' },
    { key: 'clear', label: 'Clairs', hint: 'Rien dedans, retirés', icon: 'egg' },
    { key: 'dead', label: 'Morts', hint: 'Anneau de sang, retirés', icon: 'eggDead' },
    { key: 'doubtful', label: 'Douteux', hint: 'À revoir plus tard', icon: 'eggDoubt' },
  ];
  protected readonly counts = signal({ fertile: 0, clear: 0, dead: 0, doubtful: 0 });
  protected readonly total = computed(() => Object.values(this.counts()).reduce((a, b) => a + b, 0));
  protected readonly freed = computed(() => placesFreedByCandling({ examined: this.total(), ...this.counts() }));
  protected readonly save = command((_api, body: unknown) => this.outbox.send<IncubationBatch & { freed: number }>(`/batches/${this.id()}/candlings`, body, 'Mirage'), {
    success: (r) => r.queued ? 'Mirage gardé en attente d’envoi' : `Mirage enregistré · +${r.result.freed} places libres`,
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
    this.save.mutate({ date: this.fmt.today(), examined: this.total(), ...this.counts() }, { onSuccess: () => void this.router.navigate(['/chargements', this.id()], { replaceUrl: true }) });
  }
}
