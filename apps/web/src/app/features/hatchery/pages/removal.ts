import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { REMOVAL_REASONS } from '@guettgui/contracts';
import type { LocalDate } from '@guettgui/domain';
import { Outbox } from '../../../core/offline/outbox';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { TranslocoService } from '@jsverse/transloco';
import { Chips, DateField, PageHeader, StateView, Stepper, type Option } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';

@Component({
  selector: 'gg-removal',
  imports: [Chips, DateField, PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="(mode() === 'remplacer' ? 'Remplacer' : 'Retirer') + ' · n° ' + (q.data()?.number ?? '')" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        <span class="label">Pourquoi ?</span>
        <gg-chips [options]="reasons" [(value)]="reason" label="Motif" />
        <div class="mt-6">
          <gg-stepper size="lg" [(value)]="qty" [max]="b.present" label="Œufs retirés" />
          <p class="hint mt-3 text-center">{{ b.present }} œufs dans ce chargement</p>
        </div>
        <gg-date-field class="mt-5" label="Date du retrait" [(value)]="date" [min]="b.calendar.loadedOn" [max]="fmt.today()" />
        @if (mode() === 'remplacer') { <p class="alert alert-info mt-3">Les places libérées pourront être remplies par un nouveau chargement dans la même couveuse.</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!qty() || !reason() || save.isPending() || save.isSuccess()" (click)="submit()">Retirer {{ qty() }} œuf{{ qty() > 1 ? 's' : '' }}</button></div>
  `,
})
export class RemovalPage {
  protected readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  private readonly t = inject(TranslocoService);
  readonly id = input.required<string>();
  readonly mode = input<string>('');
  protected readonly q = batchQuery(() => this.id());
  protected readonly reasons: Option<string>[] = REMOVAL_REASONS.map((r) => ({ value: r, label: this.t.translate(`removal.${r}`) }));
  protected readonly reason = signal<string | null>('CRACKED');
  protected readonly qty = signal(1);
  protected readonly date = signal<LocalDate>(this.fmt.today());
  protected readonly save = command((_api, body: unknown) => this.outbox.send(`/batches/${this.id()}/removals`, body, 'Retrait d’œufs'), { success: (result) => result.queued ? 'Saisie gardée en attente d’envoi' : `${this.qty()} œufs retirés` });

  submit() {
    this.save.mutate({ date: this.date(), quantity: this.qty(), reason: this.reason() }, {
      onSuccess: (result) => void (!result.queued && this.mode() === 'remplacer' && this.q.data() ? this.router.navigate(['/couveuses', this.q.data()!.incubatorId, 'charger'], { replaceUrl: true }) : this.router.navigate(['/chargements', this.id()], { replaceUrl: true })),
    });
  }
}
