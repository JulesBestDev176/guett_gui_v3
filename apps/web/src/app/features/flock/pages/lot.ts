import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { BreedingGroup, Housing, RearingLot } from '@guettgui/contracts';
import { command, query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { AuditMeta, Icon, PageHeader, RateView, Segmented, Sheet, StateView, Stepper } from '../../../shared/ui';

type Action = 'move' | 'adjust' | 'split' | 'promote' | 'weigh' | null;

@Component({
  selector: 'gg-lot',
  imports: [FormsModule, RouterLink, Icon, PageHeader, StateView, AuditMeta, RateView, Sheet, Stepper, Segmented, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.code ?? 'Lot'" backTo="/lots" />
    <div class="page">
      @if (q.data(); as l) {
        <div class="card">
          <div class="flex items-baseline justify-between">
            <p><span class="tnum text-[32px] font-semibold">{{ l.current }}</span> <span class="text-text">sujets</span></p>
            <span class="badge">{{ l.ageDays }} j</span>
          </div>
          <dl class="dl mt-3">
            <dt>Nés le</dt><dd>{{ fmt.day(l.hatchedOn, { relative: false }) }}</dd>
            @if (l.bracketLabel) { <dt>Tranche de prix</dt><dd>{{ l.bracketLabel }}</dd> }
            <dt>{{ l.mixedOrigins ? 'Origines' : 'Lot d’éclosion' }}</dt>
            <dd>
              @for (origin of l.origins; track $index) {
                <span class="block tnum">{{ origin.batchCode }} · {{ fmt.number(origin.quantity) }} {{ origin.quantity === 1 ? 'poussin' : 'poussins' }}</span>
              } @empty { Non renseigné }
            </dd>
            <dt>Bâtiment</dt><dd>{{ l.housingName ?? '—' }}</dd>
            <dt>Au départ</dt><dd>{{ l.initial }}</dd>
            <dt>Morts</dt><dd>{{ l.deaths }}</dd>
            <dt>Vendus</dt><dd>{{ l.sold }}</dd>
            @if (l.reserved) { <dt>Réservés</dt><dd class="text-soon">{{ l.reserved }}</dd> }
            <dt>Mortalité</dt><dd><gg-rate [rate]="l.mortality" /></dd>
          </dl>
        </div>
        @if (l.healthAlert) { <a routerLink="/sante/episodes/nouveau" [queryParams]="{ lot: l.id }" class="alert alert-bad mt-3"><gg-icon name="warning" [size]="20" />Mortalité anormale : signaler un problème de santé</a> }

        @if (session.canWrite() && l.status === 'ACTIVE') {
          <div class="mt-3 grid grid-cols-3 gap-2">
            <a routerLink="/lots/deces" [queryParams]="{ lot: l.id }" class="choice !items-center !text-center text-[14px]"><gg-icon name="chick" badge="minus" />Décès</a>
            <a routerLink="/ventes/rapide" class="choice !items-center !text-center text-[14px]"><gg-icon name="cash" badge="plus" />Vendre</a>
            <button type="button" class="choice !items-center !text-center text-[14px]" (click)="open('move')"><gg-icon name="house" />Déplacer</button>
            <button type="button" class="choice !items-center !text-center text-[14px]" (click)="open('split')"><gg-icon name="users" />Séparer</button>
            <button type="button" class="choice !items-center !text-center text-[14px]" (click)="open('promote')"><gg-icon name="hen" />Garder</button>
            <button type="button" class="choice !items-center !text-center text-[14px]" (click)="open('weigh')"><gg-icon name="scale" />Peser</button>
          </div>
          <button class="btn btn-ghost mt-2" (click)="open('adjust')">Corriger l’effectif</button>
        }

        <h2 class="section-title">Historique</h2>
        <div class="card-flush">
          @for (e of l.events; track e.id) {
            <div class="row !min-h-14 text-[15px]">
              <span class="row-main"><span class="block font-medium">{{ 'lotEvent' | label: e.type }}{{ e.detail ? ' · ' + e.detail : '' }}</span><span class="row-sub block">{{ fmt.day(e.date) }} · par {{ e.by.name }}</span></span>
              @if (e.quantity) { <b class="tnum" [class.text-bad]="['DEATH', 'SALE', 'CULL', 'SPLIT_OUT', 'PROMOTION'].includes(e.type)">{{ ['DEATH', 'SALE', 'CULL', 'SPLIT_OUT', 'PROMOTION'].includes(e.type) ? '−' : e.type === 'VACCINATION' ? '' : '+' }}{{ e.quantity }}</b> }
            </div>
          }
        </div>
        <gg-audit-meta [meta]="l.meta" />
      } @else { <gg-state kind="loading" /> }
    </div>

    <gg-sheet [open]="action() !== null" (openChange)="!$event && action.set(null)" [title]="titles[action() ?? 'move']">
      @switch (action()) {
        @case ('move') {
          <div class="flex flex-col gap-2">
            @for (h of housings.data(); track h.id) {
              <button type="button" role="radio" class="choice" [attr.aria-checked]="housingId() === h.id" [disabled]="h.id === q.data()?.housingId || h.free < (q.data()?.current ?? 0)" (click)="housingId.set(h.id)"><b>{{ h.name }}</b><span class="hint">{{ h.free }} places libres</span></button>
            }
          </div>
          <button class="btn btn-primary mt-4" [disabled]="!housingId()" (click)="run('move', { housingId: housingId() })">Déplacer</button>
        }
        @case ('adjust') {
          <p class="hint mb-3">Pour un comptage qui ne tombe pas juste. Le motif est gardé dans l’historique.</p>
          <div class="flex justify-center"><gg-stepper size="lg" [(value)]="realCount" label="Effectif compté" /></div>
          <p class="mt-2 text-center text-text">Écart : {{ realCount() - (q.data()?.current ?? 0) }}</p>
          <input class="field mt-3" placeholder="Motif (ex. : recomptage)" [(ngModel)]="reason" />
          <button class="btn btn-primary mt-4" [disabled]="realCount() === q.data()?.current || reason.trim().length < 3" (click)="run('adjust', { delta: realCount() - (q.data()?.current ?? 0), reason: reason.trim() })">Corriger</button>
        }
        @case ('split') {
          <div class="card-flush">
            <div class="row"><span class="row-main row-title">Coqs</span><gg-stepper [(value)]="males" [max]="q.data()?.current ?? 0" label="Coqs" /></div>
            <div class="row"><span class="row-main row-title">Poules</span><gg-stepper [(value)]="females" [max]="q.data()?.current ?? 0" label="Poules" /></div>
          </div>
          <button class="btn btn-primary mt-4" [disabled]="!males() && !females()" (click)="run('split', { males: males(), females: females() })">Séparer</button>
        }
        @case ('promote') {
          <p class="hint mb-3">Ces sujets deviennent des reproducteurs nés ici et quittent le lot.</p>
          <gg-segmented [options]="[{ value: 'FEMALE', label: 'Poules' }, { value: 'MALE', label: 'Coqs' }]" [(value)]="sex" label="Sexe" />
          <div class="mt-4 flex justify-center"><gg-stepper size="lg" [(value)]="count" [min]="1" [max]="q.data()?.current ?? 1" label="Nombre" /></div>
          <label class="label mt-4" for="g">Groupe (facultatif)</label>
          <select id="g" class="field" [(ngModel)]="groupId"><option [ngValue]="null">Plus tard</option>@for (g of groups.data(); track g.id) { @if (g.breedId === q.data()?.breedId) { <option [ngValue]="g.id">{{ g.name }}</option> } }</select>
          <button class="btn btn-primary mt-4" (click)="run('promote', { count: count(), sex: sex(), groupId: groupId ?? undefined })">Garder {{ count() }}</button>
        }
        @case ('weigh') {
          <div class="card-flush">
            <div class="row"><span class="row-main row-title">Sujets pesés</span><gg-stepper [(value)]="sample" [min]="1" label="Sujets pesés" /></div>
          </div>
          <label class="label mt-4" for="w">Poids total (grammes)</label>
          <input id="w" class="field" inputmode="numeric" [(ngModel)]="grams" />
          @if (grams && sample()) { <p class="mt-2 text-text">Moyenne : <b>{{ avg() }} g</b></p> }
          <button class="btn btn-primary mt-4" [disabled]="!grams" (click)="run('weighings', { sampleSize: sample(), totalGrams: +grams })">Enregistrer</button>
        }
      }
    </gg-sheet>
  `,
})
export class LotPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<RearingLot>(() => ['rearing-lot', this.id()], () => `/rearing-lots/${this.id()}`);
  protected readonly housings = query<Housing[]>(() => ['housings'], () => '/housings');
  protected readonly groups = query<BreedingGroup[]>(() => ['groups'], () => '/groups');
  protected readonly action = signal<Action>(null);
  protected readonly housingId = signal<string | null>(null);
  protected readonly realCount = signal(0);
  protected readonly males = signal(0);
  protected readonly females = signal(0);
  protected readonly count = signal(1);
  protected readonly sex = signal<'MALE' | 'FEMALE' | null>('FEMALE');
  protected readonly sample = signal(5);
  protected groupId: string | null = null;
  protected grams = '';
  protected reason = '';
  protected readonly titles: Record<NonNullable<Action>, string> = { move: 'Déplacer le lot', adjust: 'Corriger l’effectif', split: 'Séparer par sexe', promote: 'Garder comme reproducteurs', weigh: 'Pesée' };
  avg() {
    return Math.round(Number(this.grams) / this.sample());
  }
  private readonly mutate = command((api, x: { path: string; body: object }) => api.post(`/rearing-lots/${this.id()}/${x.path}`, { date: this.fmt.today(), ...x.body }), { success: () => 'Enregistré' });

  open(a: Action) {
    this.realCount.set(this.q.data()?.current ?? 0);
    this.action.set(a);
  }

  run(path: string, body: object) {
    this.mutate.mutate({ path, body }, { onSuccess: () => this.action.set(null) });
  }
}
