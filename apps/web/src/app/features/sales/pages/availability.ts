import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import type { AvailabilityRow } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { Chips, ForecastChip, Icon, PageHeader, Segmented, StateView, type Option } from '../../../shared/ui';
import { breedsQuery, whatsappLink } from '../data-access/sales';

/** Maquette « Disponibilités » : semaine, race, âge ; déjà nés + prévus − réservés ; partage WhatsApp. */
@Component({
  selector: 'gg-availability',
  imports: [Chips, ForecastChip, Icon, PageHeader, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Disponibilités" />
    <div class="page !pb-40">
      <div class="flex items-center justify-between gap-2">
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white" aria-label="Semaine précédente" [disabled]="week() === 0" (click)="week.set(week() - 1)"><gg-icon name="back" [size]="20" /></button>
        <span class="chip on">{{ weekLabel() }}</span>
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white" aria-label="Semaine suivante" [disabled]="week() >= 6" (click)="week.set(week() + 1)"><gg-icon name="chevron" [size]="20" /></button>
      </div>
      <div class="mt-4"><gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" /></div>
      <div class="-mx-4 mt-3 overflow-x-auto px-4 pb-1"><gg-chips [options]="ageOptions()" [(value)]="rowKey" label="Âge" /></div>

      @if (q.isPending()) { <div class="mt-4"><gg-state kind="loading" /></div> }
      @else if (row(); as r) {
        <div class="card-flush mt-4">
          <div class="row !min-h-14"><span class="row-main">Déjà {{ r.product === 'BIRD' ? 'nés' : 'en stock' }}</span><b class="tnum">{{ r.certain }}</b></div>
          <div class="row !min-h-14"><span class="row-main flex items-center gap-2">Prévus <gg-forecast /></span><b class="tnum">≈ {{ r.forecast }}</b></div>
          <div class="row !min-h-14"><span class="row-main">Réservés</span><b class="tnum text-soon">− {{ r.reserved }}</b></div>
        </div>
        <div class="card mt-3 grid grid-cols-2 gap-3" [class.!border-dashed]="r.includesForecast" [class.!border-dash]="r.includesForecast">
          <div><p class="text-[15px] text-text">Disponibles</p><p class="tnum text-[34px] font-semibold leading-tight">{{ r.includesForecast ? '≈ ' : '' }}{{ r.available }}</p></div>
          <div class="text-right"><p class="text-[15px] text-text">Prix</p><p class="tnum text-[22px] font-semibold leading-tight">{{ r.unitPriceMinor !== null ? fmt.money(r.unitPriceMinor) : '—' }}</p><p class="text-[13px] text-detail">{{ r.product === 'BIRD' ? 'le sujet' : 'l’œuf' }}</p></div>
        </div>
        @if (r.includesForecast) { <p class="hint mt-2 px-1">Une partie vient des éclosions prévues : à confirmer au client.</p> }
      }
    </div>
    <div class="bottom-bar"><a class="btn btn-primary" [href]="shareLink()" target="_blank" rel="noopener"><gg-icon name="share" [size]="20" />Partager sur WhatsApp</a></div>
  `,
})
export class AvailabilityPage {
  protected readonly fmt = inject(Format);
  private readonly session = inject(Session);
  protected readonly breeds = breedsQuery();
  protected readonly week = signal(0);
  protected readonly breedId = signal<string | null>(null);
  protected readonly rowKey = signal<string | null>(null);
  protected readonly date = computed<LocalDate>(() => addDays(this.fmt.today(), this.week() * 7));
  protected readonly q = query<AvailabilityRow[]>(() => ['availability', this.breedId(), this.date()], () => (this.breedId() ? '/availability' : null), () => ({ breedId: this.breedId(), date: this.date() }));
  protected readonly breedOptions = computed<Option<string | null>[]>(() => (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })));
  protected readonly ageOptions = computed<Option<string | null>[]>(() => (this.q.data() ?? []).map((r) => ({ value: r.ageBracketId ?? r.product, label: r.product === 'BIRD' ? r.label : r.product === 'HATCHING_EGG' ? 'Œufs' : 'Œufs à manger' })));
  protected readonly row = computed(() => (this.q.data() ?? []).find((r) => (r.ageBracketId ?? r.product) === this.rowKey()) ?? this.q.data()?.[0] ?? null);
  protected readonly weekLabel = computed(() => `${this.fmt.day(this.date(), { relative: false })} – ${this.fmt.day(addDays(this.date(), 6), { relative: false })}`);

  protected readonly shareLink = computed(() => {
    const breed = this.breeds.data()?.find((b) => b.id === this.breedId())?.name ?? '';
    const lines = (this.q.data() ?? []).filter((r) => r.available > 0).map((r) => `• ${r.label} : ${r.includesForecast ? 'environ ' : ''}${r.available}${r.unitPriceMinor !== null ? ' à ' + this.fmt.money(r.unitPriceMinor) : ''}`);
    return whatsappLink(`${this.session.farm()?.name ?? ''} — ${breed}, semaine du ${this.weekLabel()}\n${lines.join('\n') || 'Plus rien de disponible cette semaine.'}`);
  });

  constructor() {
    effect(() => {
      const b = this.breeds.data();
      if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id);
    });
  }
}
