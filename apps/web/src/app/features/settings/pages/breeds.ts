import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { Breed } from '@guettgui/contracts';
import { STARTER_BREED_PARAMS } from '@guettgui/domain';
import { FormsModule } from '@angular/forms';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Icon, PageHeader, Sheet, StateView, Stepper } from '../../../shared/ui';

/** Races créées par l'éleveur, chacune avec son propre calendrier (ADR 0010). */
@Component({
  selector: 'gg-breeds',
  imports: [FormsModule, Icon, PageHeader, Sheet, StateView, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Races" />
    <div class="page">
      @if (q.data(); as list) {
        @if (!list.length) { <gg-state title="Aucune race" message="Ajoutez les races que vous élevez." icon="hen" /> }
        <div class="flex flex-col gap-3">
          @for (b of list; track b.id) {
            <button type="button" class="card text-left" [disabled]="!session.canWrite()" (click)="edit(b)">
              <div class="flex items-center justify-between"><b class="text-[18px]">{{ b.name }}</b><span class="badge">{{ b.shortCode }}</span></div>
              <p class="mt-2 text-[14px] text-text">Mirage J{{ b.params.candlingDay }} · éclosion J{{ b.params.hatchStartDay }} · clôture J{{ b.params.closeDay }} · retourner jusqu’à J{{ b.params.turningStopDay }}</p>
            </button>
          }
        </div>
      } @else { <gg-state kind="loading" /> }
      @if (session.canWrite()) { <button class="btn btn-outline mt-4 w-full" (click)="edit(null)"><gg-icon name="plus" [size]="20" />Nouvelle race</button> }
    </div>
    <gg-sheet [(open)]="open" [title]="editing() ? editing()!.name : 'Nouvelle race'">
      <div class="grid grid-cols-3 gap-3">
        <input class="field col-span-2" placeholder="Nom" [(ngModel)]="name" aria-label="Nom" />
        <input class="field uppercase" placeholder="Code" maxlength="5" [(ngModel)]="code" aria-label="Code court" />
      </div>
      <div class="card-flush mt-3">
        <div class="row"><span class="row-main row-title">Mirage (jour)</span><gg-stepper [(value)]="p.candlingDay" [min]="1" [max]="60" label="Jour du mirage" /></div>
        <div class="row"><span class="row-main row-title">Début d’éclosion</span><gg-stepper [(value)]="p.hatchStartDay" [min]="2" [max]="60" label="Jour d’éclosion" /></div>
        <div class="row"><span class="row-main row-title">Arrêt des retournements</span><gg-stepper [(value)]="p.turningStopDay" [min]="1" [max]="60" label="Arrêt des retournements" /></div>
        <div class="row"><span class="row-main row-title">Clôture (jour)</span><gg-stepper [(value)]="p.closeDay" [min]="2" [max]="70" label="Jour de clôture" /></div>
      </div>
      <button class="btn btn-primary mt-4" [disabled]="!name.trim() || code.trim().length < 2" (click)="submit()">Enregistrer</button>
    </gg-sheet>
  `,
})
export class BreedsPage {
  protected readonly session = inject(Session);
  protected readonly q = query<Breed[]>(() => ['breeds'], () => '/breeds');
  protected readonly open = signal(false);
  protected readonly editing = signal<Breed | null>(null);
  protected name = '';
  protected code = '';
  protected readonly p = { candlingDay: signal(7), hatchStartDay: signal(21), turningStopDay: signal(18), closeDay: signal(24) };
  private readonly save = command((api, x: { id: string | null; body: object; version?: number }) => (x.id ? api.patch(`/breeds/${x.id}`, x.body, x.version) : api.post('/breeds', x.body)), { success: () => 'Race enregistrée' });

  edit(b: Breed | null) {
    this.editing.set(b);
    this.name = b?.name ?? '';
    this.code = b?.shortCode ?? '';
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
    this.save.mutate({ id: b?.id ?? null, body: { name: this.name.trim(), shortCode: this.code.trim().toUpperCase(), params }, version: b?.meta.version }, { onSuccess: () => this.open.set(false) });
  }
}
