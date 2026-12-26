import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { IncubationBatch, Incubator } from '@guettgui/contracts';
import { QueryClient } from '@tanstack/angular-query-experimental';
import { diffDays } from '@guettgui/domain';
import { ApiError } from '../../../core/api/api';
import { Outbox } from '../../../core/offline/outbox';
import { Toasts } from '../../../core/ui/toast';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { LabelPipe } from '../../../core/i18n/i18n';
import { Art, AuditMeta, Icon, PageHeader, StateView } from '../../../shared/ui';
import { breedsQuery } from '../data-access/hatchery';

/** Une couleur par chargement en cours, dans l'ordre. */
const BATCH_COLORS = ['#4db879', '#fbd66b', '#eeb57e', '#0b5c3a', '#9fc9f0'];

@Component({
  selector: 'gg-incubator',
  imports: [Art, AuditMeta, Icon, LabelPipe, PageHeader, RouterLink, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header [title]="q.data()?.name ?? 'Couveuse'" backTo="/couveuses" />
    <div class="page" [class.!pb-40]="canLoad()">
      @if (q.data(); as i) {
        <section class="hero">
          @if (i.status !== 'ACTIVE') { <span class="hero-tag hero-tag-soon">En maintenance</span> }
          <gg-art name="incubator" [size]="90" class="hero-art" />
          <p class="hero-value">{{ i.occupied }}<small> / {{ i.capacity }} places</small></p>
          <p class="hero-sub">{{ i.type === 'MANUAL' ? 'Manuelle, à retourner ' + i.turnsPerDay + ' fois par jour' : 'Automatique, elle retourne les œufs seule' }}</p>
        </section>

        @if (i.capacity <= maxEggs) {
          <div class="card mt-3">
            <div class="grid gap-x-1.5 gap-y-[7px]" [style.grid-template-columns]="'repeat(' + columns() + ', 1fr)'" aria-hidden="true">
              @for (e of eggs(); track $index) { <span class="egg-shape mx-auto h-[25px] w-[21px]" [class.border-[1.5px]]="!e" [class.border-dashed]="!e" [class.border-dash]="!e" [style.background]="e"></span> }
            </div>
            <ul class="m-0 mt-3.5 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[13.5px] font-medium">
              @for (b of open(); track b.id) { <li class="flex items-center gap-2"><span class="egg-shape h-[15px] w-3" [style.background]="b.color"></span>N° {{ b.number }}, {{ b.readyToTransfer ? b.readyToTransfer + ' poussins' : b.present + ' œufs' }}</li> }
              <li class="flex items-center gap-2"><span class="egg-shape h-[15px] w-3 border-[1.5px] border-dashed border-dash"></span>{{ i.free }} libre{{ i.free > 1 ? 's' : '' }}</li>
            </ul>
          </div>
        }

        @if (i.turningToday.length) {
          <h2 class="section-title">Retourner les œufs</h2>
          <div class="grid grid-flow-col auto-cols-fr gap-2">
            @for (t of i.turningToday; track t.time) {
              @if (t.done) {
                <div class="rounded-[18px] bg-brand-tint px-3 py-2.5"><p class="flex items-center gap-1.5 font-bold text-brand-text"><gg-icon name="check" [size]="17" [stroke]="2.4" />{{ t.time }}</p><p class="mt-0.5 truncate text-[13px] text-text">{{ t.doneBy?.name }}</p></div>
              } @else {
                <button type="button" class="rounded-[18px] border-0 bg-soon-tint px-3 py-2.5 text-left text-soon disabled:opacity-60" [disabled]="!session.canWrite()" [attr.aria-label]="'Marquer le retournement de ' + t.time + ' comme fait'" (click)="turn(i, t.time)"><span class="flex items-center gap-1.5 font-bold"><gg-icon name="turn" [size]="17" [stroke]="2.1" />{{ t.time }}</span><span class="mt-0.5 block text-[13px]">À faire</span></button>
              }
            }
          </div>
        }

        <h2 class="section-title">En cours</h2>
        @if (open().length) {
          <div class="card-flush">
            @for (b of open(); track b.id) {
              <a [routerLink]="['/chargements', b.id]" class="row !block">
                <span class="flex items-baseline justify-between gap-2"><b class="font-semibold">N° {{ b.number }}, {{ breed(b.breedId) }}, {{ b.readyToTransfer ? b.readyToTransfer + ' poussins' : b.present + ' œufs' }}</b><span class="shrink-0 text-[13.5px] text-text">{{ 'batch' | label: b.status }}</span></span>
                <span class="mt-2 flex items-center gap-3"><span class="gauge flex-1"><span [style.width.%]="b.progress"></span></span><b class="text-[13.5px] text-brand-text">J{{ b.day }}</b></span>
              </a>
            }
          </div>
        } @else { <gg-state title="Aucun œuf en couveuse" icon="incubator" /> }

        @if (closed().length) {
          <h2 class="section-title">Terminés</h2>
          <div class="card-flush">
            @for (b of closed(); track b.id) {
              <a [routerLink]="['/chargements', b.id]" class="row">
                <span class="tile"><gg-art name="chick" [size]="30" /></span>
                <span class="row-main"><span class="row-title block">N° {{ b.number }}, {{ breed(b.breedId) }}</span><span class="row-sub block">Chargé {{ fmt.day(b.calendar.loadedOn) }}, {{ b.loaded }} œufs</span></span>
                <gg-icon name="chevron" [size]="20" color="var(--color-dash)" />
              </a>
            }
          </div>
        }
        <gg-audit-meta [meta]="i.meta" verb="Ajoutée" />
      } @else { <gg-state kind="loading" /> }
    </div>
    @if (canLoad()) { <div class="bottom-bar"><a [routerLink]="['/couveuses', id(), 'charger']" class="btn btn-primary">Charger des œufs</a></div> }
  `,
})
export class IncubatorPage {
  private readonly outbox = inject(Outbox);
  private readonly toasts = inject(Toasts);
  private readonly qc = inject(QueryClient);
  protected readonly fmt = inject(Format);
  protected readonly session = inject(Session);
  readonly id = input.required<string>();
  protected readonly q = query<Incubator & { batches: IncubationBatch[] }>(() => ['incubator', this.id()], () => `/incubators/${this.id()}`);
  private readonly breeds = breedsQuery();
  /** Au-delà, un dessin par œuf serait illisible sur un téléphone. */
  protected readonly maxEggs = 120;
  protected readonly canLoad = computed(() => { const i = this.q.data(); return !!i && this.session.canWrite() && i.free > 0 && i.status === 'ACTIVE'; });
  protected readonly columns = computed(() => ((this.q.data()?.capacity ?? 0) > 60 ? 10 : (this.q.data()?.capacity ?? 0) > 36 ? 8 : 6));
  protected readonly open = computed(() => (this.q.data()?.batches ?? []).filter((b) => b.status !== 'CLOSED')
    .map((b, i) => ({ ...b, color: BATCH_COLORS[i % BATCH_COLORS.length]!, progress: Math.min(100, Math.max(2, (diffDays(this.fmt.today(), b.calendar.loadedOn) / Math.max(1, diffDays(b.calendar.closeOn, b.calendar.loadedOn))) * 100)) })));
  protected readonly closed = computed(() => (this.q.data()?.batches ?? []).filter((b) => b.status === 'CLOSED'));
  /** Une couleur par œuf présent, puis `null` pour chaque place libre. */
  protected readonly eggs = computed(() => {
    const present = this.open().flatMap((b) => Array.from({ length: b.present + b.readyToTransfer }, () => b.color as string | null));
    return [...present, ...Array.from({ length: Math.max(0, (this.q.data()?.capacity ?? 0) - present.length) }, () => null)];
  });

  async turn(i: Incubator, time: string) {
    try {
      const r = await this.outbox.send(`/incubators/${i.id}/turnings`, { date: this.fmt.today(), time }, `Retournement ${i.name} ${time}`);
      void this.qc.invalidateQueries();
      this.toasts.show(r.queued ? 'Retournement gardé, envoi au retour du réseau' : `Retournement de ${time} noté`, r.queued ? 'info' : 'ok');
    } catch (e) {
      this.toasts.error(e instanceof ApiError ? e.message : 'Erreur inattendue');
    }
  }

  breed(id: string) {
    return this.breeds.data()?.find((b) => b.id === id)?.name ?? '';
  }
}
