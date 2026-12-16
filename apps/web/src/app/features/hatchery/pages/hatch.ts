import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Outbox } from '../../../core/offline/outbox';
import { command } from '../../../core/api/queries';
import { Format } from '../../../core/format/format';
import { PageHeader, StateView, Stepper } from '../../../shared/ui';
import { batchQuery } from '../data-access/hatchery';

@Component({
  selector: 'gg-hatch',
  imports: [PageHeader, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Éclosions · n° ' + (q.data()?.number ?? '')" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        <div class="card py-6">
          <p class="mb-4 text-center text-[15px] text-text">Poussins vivants et en forme</p>
          <gg-stepper size="lg" [(value)]="alive" [max]="b.present" label="Poussins vivants" />
        </div>
        <div class="card-flush mt-3">
          <div class="row"><span class="row-main"><span class="row-title block">Faibles</span><span class="row-sub block">Vivants mais à surveiller</span></span><gg-stepper [(value)]="weak" [max]="b.present" label="Poussins faibles" /></div>
          <div class="row"><span class="row-main"><span class="row-title block">Morts à l’éclosion</span></span><gg-stepper [(value)]="dead" [max]="b.present" label="Morts à l’éclosion" /></div>
        </div>
        <p class="hint mt-3 px-1">{{ b.present - total() }} œufs resteront en couveuse. Vous pourrez noter d’autres éclosions plus tard.</p>
        @if (total() > b.present) { <p class="alert alert-bad mt-3">Plus d’éclosions que d’œufs présents ({{ b.present }}).</p> }
      } @else { <gg-state kind="loading" /> }
    </div>
    <div class="bottom-bar"><button class="btn btn-primary" [disabled]="!total() || total() > (q.data()?.present ?? 0) || save.isPending() || save.isSuccess()" (click)="submit()">Enregistrer {{ alive() + weak() }} poussins</button></div>
  `,
})
export class HatchPage {
  private readonly fmt = inject(Format);
  private readonly router = inject(Router);
  private readonly outbox = inject(Outbox);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  protected readonly alive = signal(0);
  protected readonly weak = signal(0);
  protected readonly dead = signal(0);
  protected readonly total = computed(() => this.alive() + this.weak() + this.dead());
  protected readonly save = command((_api, body: unknown) => this.outbox.send(`/batches/${this.id()}/hatches`, body, 'Éclosion'), { success: (result) => result.queued ? 'Saisie gardée en attente d’envoi' : `${this.alive() + this.weak()} éclosions notées` });

  submit() {
    this.save.mutate({ date: this.fmt.today(), alive: this.alive(), weak: this.weak(), deadAtHatch: this.dead() }, { onSuccess: () => void this.router.navigate(['/chargements', this.id()], { replaceUrl: true }) });
  }
}
