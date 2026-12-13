import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { PageHeader, StateView, Stepper } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';

type Reason = 'INFERTILE' | 'DEAD_IN_SHELL' | 'LATE_DEATH' | 'CONTAMINATED' | 'OTHER';

/** Clôture : chaque œuf restant reçoit une cause, sinon le bilan ne tombe pas juste. */
@Component({
  selector: 'gg-close',
  imports: [RouterLink, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Clôturer · n° ' + (q.data()?.number ?? '')" />
    <div class="page !pb-40">
      @if (q.data()?.status === 'CLOSED') {
        <gg-state title="Chargement déjà clôturé" message="Son bilan est prêt." icon="check" />
        <a class="btn btn-outline mt-4 w-full" [routerLink]="['/chargements', id(), 'bilan']">Voir le bilan</a>
      } @else if (q.data(); as b) {
        <p class="mb-4 text-[16px] text-text">{{ b.present ? 'Dites ce que sont devenus les ' + b.present + ' œufs non éclos.' : 'Tous les œufs sont comptés.' }}</p>
        @if (b.present) {
          <div class="card-flush">
            @for (r of reasons; track r.key) {
              <div class="row"><span class="row-main row-title">{{ r.label }}</span><gg-stepper [value]="split()[r.key]" (valueChange)="set(r.key, $event)" [max]="b.present" [label]="r.label" /></div>
            }
          </div>
          <div class="card mt-3 flex items-center justify-between" [class.!bg-bad-tint]="assigned() !== b.present">
            <span class="text-[15px]">Répartis</span><span class="tnum text-[20px] font-semibold" [class.text-bad]="assigned() !== b.present" [class.text-good]="assigned() === b.present">{{ assigned() }} / {{ b.present }}</span>
          </div>
        }
        @if (early()) {
          <label class="label mt-4" for="why">Pourquoi clôturer avant le {{ fmt.day(b.calendar.closeOn, { relative: false }) }} ?</label>
          <input id="why" class="field" [value]="why()" (input)="why.set($any($event.target).value)" />
        }
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (q.data()?.status !== 'CLOSED') {
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="assigned() !== (q.data()?.present ?? -1) || (early() && !why().trim()) || save.isPending()" (click)="submit()">Clôturer</button></div>
    }
  `,
})
export class ClosePage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  protected readonly reasons: Array<{ key: Reason; label: string }> = [
    { key: 'DEAD_IN_SHELL', label: 'Mort dans la coquille' },
    { key: 'LATE_DEATH', label: 'Mort tard' },
    { key: 'INFERTILE', label: 'Clair oublié' },
    { key: 'CONTAMINATED', label: 'Pourri' },
    { key: 'OTHER', label: 'Autre' },
  ];
  protected readonly split = signal<Record<Reason, number>>({ INFERTILE: 0, DEAD_IN_SHELL: 0, LATE_DEATH: 0, CONTAMINATED: 0, OTHER: 0 });
  protected readonly assigned = computed(() => Object.values(this.split()).reduce((a, b) => a + b, 0));
  protected readonly early = computed(() => { const b = this.q.data(); return !!b && this.fmt.today() < b.calendar.closeOn; });
  protected readonly why = signal('');
  protected readonly save = command((api, body: unknown) => api.post(`/batches/${this.id()}/close`, body), { success: () => 'Chargement clôturé' });

  set(k: Reason, v: number) {
    this.split.update((s) => ({ ...s, [k]: v }));
  }

  submit() {
    const breakdown = Object.entries(this.split()).filter(([, q]) => q > 0).map(([reason, quantity]) => ({ reason, quantity }));
    this.save.mutate({ date: this.fmt.today(), breakdown, earlyReason: this.early() ? this.why().trim() : undefined }, { onSuccess: () => void this.router.navigate(['/chargements', this.id(), 'bilan'], { replaceUrl: true }) });
  }
}
