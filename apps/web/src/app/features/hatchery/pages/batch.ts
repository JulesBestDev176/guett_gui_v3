import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import type { Incubator } from '@guettgui/contracts';
import { AuditMeta, ForecastChip, Icon, PageHeader, StateView, type IconName } from '../../../shared/ui';
import { diffDays } from '@guettgui/domain';
import { batchQuery, breedsQuery } from '../data-access/hatchery';

/** Maquette « Chargement » : jour, frise Chargé → Mirage → Éclosion → Fin, poussins attendus, actions. */
@Component({
  selector: 'gg-batch',
  imports: [RouterLink, Icon, PageHeader, StateView, AuditMeta, ForecastChip, LabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="'Chargement n° ' + (q.data()?.number ?? '')" />
    <div class="page !pb-40">
      @if (q.data(); as b) {
        <div class="card">
          <div class="flex items-start justify-between">
            <div>
              <span class="badge" [class.badge-good]="b.status !== 'CLOSED'" [class.badge-brand]="b.status === 'CLOSED'">{{ b.status === 'CLOSED' ? 'Clôturé' : 'Jour ' + b.day }}</span>
              <h2 class="mt-2 text-[22px] font-bold leading-tight">{{ b.incubatorName }}</h2>
              <p class="mt-0.5 text-[15px] text-text">{{ breed(b.breedId) }}</p>
            </div>
            <div class="text-right">
              <p class="font-display tnum text-[28px] font-extrabold">{{ b.present }}</p>
              <p class="text-[13px] text-detail">{{ b.loaded !== b.present ? 'sur ' + b.loaded + ' chargés' : 'œufs' }}</p>
            </div>
          </div>

          <ol class="relative mt-5 grid grid-cols-4" aria-label="Étapes">
            <span class="absolute left-[12.5%] right-[12.5%] top-[17px] h-0.5 bg-line" aria-hidden="true"></span>
            @for (s of steps(); track s.label) {
              <li class="relative flex flex-col items-center gap-1 text-center">
                <span class="flex size-9 items-center justify-center rounded-full border-2" [class.bg-brand-tint-2]="s.state === 'done'" [class.border-brand]="s.state !== 'todo'" [class.text-brand-text]="s.state === 'done'" [class.bg-white]="s.state !== 'done'" [class.border-line-strong]="s.state === 'todo'" [class.border-dashed]="s.state === 'todo'">
                  @if (s.state === 'done') { <gg-icon name="check" [size]="16" [stroke]="2.5" /> } @else { <gg-icon [name]="s.icon" [size]="16" /> }
                </span>
                <span class="text-[13px] font-medium" [class.text-detail]="s.state === 'todo'">{{ s.label }}</span>
                <span class="tnum text-[12px] text-detail">{{ fmt.day(s.date, { relative: false }) }}</span>
              </li>
            }
          </ol>
        </div>

        @if (b.expectedChicks; as f) {
          <div class="card mt-3 flex items-center gap-3 !border-dashed !border-dash">
            <gg-icon name="chick" color="var(--color-text)" />
            <span class="flex-1"><span class="block text-[15px] text-text">Poussins attendus</span><span class="tnum text-[22px] font-semibold">≈ {{ f.value }}</span><span class="block text-[13px] text-detail">{{ 'reliability' | label: f.reliability }}</span></span>
            <gg-forecast />
          </div>
        } @else if (b.hatched) {
          <div class="card mt-3"><dl class="dl"><dt>Éclos vivants</dt><dd>{{ alive() }}</dd><dt>Déjà sortis</dt><dd>{{ b.transferred }}</dd><dt>À sortir</dt><dd>{{ b.readyToTransfer }}</dd></dl></div>
        }

        @if (b.status !== 'CLOSED' && session.canWrite()) {
          <div class="mt-3 grid grid-cols-2 gap-3">
            <a [routerLink]="['retrait']" class="choice !items-center !text-center"><gg-icon name="trash" [size]="26" />Retirer</a>
            <a [routerLink]="['retrait']" [queryParams]="{ mode: 'remplacer' }" class="choice !items-center !text-center"><gg-icon name="swap" [size]="26" />Remplacer</a>
            <a [routerLink]="['eclosions']" class="choice !items-center !text-center" [class.pointer-events-none]="!canHatch()" [class.opacity-45]="!canHatch()" [attr.aria-disabled]="!canHatch()"><gg-icon name="eggCracked" [size]="26" />Éclosion</a>
            <a [routerLink]="['cloture']" class="choice !items-center !text-center" [class.pointer-events-none]="!canClose()" [class.opacity-45]="!canClose()" [attr.aria-disabled]="!canClose()"><gg-icon name="flag" [size]="26" />Clôturer</a>
          </div>
          @if (b.readyToTransfer > 0) {
            <a routerLink="/sorties/nouvelle" [queryParams]="{ batch: b.id }" class="btn btn-outline mt-3 w-full"><gg-icon name="chick" [size]="20" />Sortir {{ b.readyToTransfer }} poussins</a>
          }
        }

        @if (b.status === 'CLOSED') { <a [routerLink]="['bilan']" class="btn btn-outline mt-3 w-full"><gg-icon name="chart" [size]="20" />Voir le bilan</a> }

        <h2 class="section-title">Œufs chargés</h2>
        <div class="card-flush">
          @for (s of b.sources; track s.collectionId) {
            <div class="row !min-h-14 text-[15px]"><span class="row-main"><span class="row-title block">{{ fmt.day(s.collectionDate, { relative: false }) }} · lot {{ s.lotCode }}</span><span class="row-sub block tnum">Âge {{ sourceAge(s.collectionDate) }} j · couveuse {{ incubatorAge(s.collectionDate) }} j</span></span><span class="tnum font-semibold">{{ s.quantity }}</span></div>
          }
        </div>

        @if (b.candlings.length || b.removals.length || b.hatches.length) {
          <h2 class="section-title">Suivi</h2>
          <div class="card-flush">
            @for (c of b.candlings; track c.id) { <div class="row !min-h-14 text-[15px]"><gg-icon name="candle" /><span class="row-main">Mirage : {{ c.fertile }} fécondés sur {{ c.examined }}<span class="row-sub block">{{ fmt.day(c.date) }} · par {{ c.by.name }}</span></span></div> }
            @for (r of b.removals; track r.id) { <div class="row !min-h-14 text-[15px]"><gg-icon name="trash" /><span class="row-main">{{ r.quantity }} retirés · {{ 'removal' | label: r.reason }}<span class="row-sub block">Jour {{ r.day }} · par {{ r.by.name }}</span></span></div> }
            @for (h of b.hatches; track h.id) { <div class="row !min-h-14 text-[15px]"><gg-icon name="eggCracked" /><span class="row-main">{{ h.alive + h.weak }} éclos vivants{{ h.deadAtHatch ? ', ' + h.deadAtHatch + ' morts' : '' }}<span class="row-sub block">{{ fmt.day(h.date) }} · par {{ h.by.name }}</span></span></div> }
          </div>
        }

        <p class="mt-4 px-1 text-[13px] text-detail">Chargé par <b class="font-medium text-text">{{ b.meta.createdBy.name }}</b>{{ lastTurning() }}</p>
        <gg-audit-meta [meta]="b.meta" verb="Chargé" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (q.data(); as b) {
      @if (session.canWrite() && b.status !== 'CLOSED' && !b.candlings.length) {
        @if (fmt.today() >= b.calendar.candlingOn) {
          <div class="bottom-bar"><a [routerLink]="['mirage']" class="btn btn-primary">Mirer maintenant</a></div>
        } @else {
          <p class="hint mt-3">Mirage possible à partir du {{ fmt.day(b.calendar.candlingOn, { relative: false }) }}</p>
        }
      }
    }
  `,
})
export class BatchPage {
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = batchQuery(() => this.id());
  private readonly breeds = breedsQuery();
  private readonly inc = query<Incubator>(() => ['incubator', this.q.data()?.incubatorId], () => (this.q.data() ? `/incubators/${this.q.data()!.incubatorId}` : null));

  protected readonly alive = computed(() => (this.q.data()?.hatches ?? []).reduce((a, h) => a + h.alive + h.weak, 0));
  protected readonly canHatch = computed(() => { const b = this.q.data(); return !!b && this.fmt.today() >= b.calendar.hatchStartOn && b.present > 0; });
  protected readonly canClose = computed(() => { const b = this.q.data(); return !!b && b.readyToTransfer === 0 && (b.hatched > 0 || this.fmt.today() >= b.calendar.closeOn); });

  protected readonly steps = computed(() => {
    const b = this.q.data();
    if (!b) return [];
    const t = this.fmt.today();
    const st = (done: boolean, date: string): 'done' | 'now' | 'todo' => (done ? 'done' : date <= t ? 'now' : 'todo');
    return [
      { label: 'Chargé', icon: 'incubator' as IconName, date: b.calendar.loadedOn, state: 'done' as const },
      { label: 'Mirage', icon: 'candle' as IconName, date: b.calendar.candlingOn, state: st(b.candlings.length > 0, b.calendar.candlingOn) },
      { label: 'Éclosion', icon: 'eggCracked' as IconName, date: b.calendar.hatchStartOn, state: st(b.hatched > 0, b.calendar.hatchStartOn) },
      { label: 'Fin', icon: 'flag' as IconName, date: b.calendar.closeOn, state: st(b.status === 'CLOSED', b.calendar.closeOn) },
    ];
  });

  protected readonly lastTurning = computed(() => {
    const i = this.inc.data();
    const done = i?.turningToday.filter((t) => t.done).at(-1);
    return done?.doneBy ? ` · ${done.doneBy.name} a retourné à ${done.doneAt ? this.fmt.time(done.doneAt) : done.time}` : '';
  });

  /** Âge réel de l'œuf : aujourd'hui − date de ponte. */
  sourceAge(collectionDate: string): number {
    return diffDays(this.fmt.today(), collectionDate);
  }

  /** Âge en couveuse : aujourd'hui − date de mise en couveuse. */
  incubatorAge(collectionDate: string): number {
    const loaded = this.q.data()?.calendar.loadedOn;
    return loaded ? diffDays(this.fmt.today(), loaded) : this.sourceAge(collectionDate);
  }

  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
