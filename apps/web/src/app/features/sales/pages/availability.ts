import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AvailabilityRow, Order } from '@guettgui/contracts';
import { addDays, type LocalDate } from '@guettgui/domain';
import { query } from '../../../core/api/queries';
import { Session } from '../../../core/auth/session';
import { Format } from '../../../core/format/format';
import { ForecastChip, Icon, PageHeader, Segmented, StateView, type Option } from '../../../shared/ui';
import { breedsQuery, whatsappLink } from '../data-access/sales';

/** Page Disponibilités : semaine, race, article ; détail certain / prévu / réservé + commandes de la semaine. */
@Component({
  selector: 'gg-availability',
  imports: [FormsModule, ForecastChip, Icon, PageHeader, Segmented, StateView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <gg-page-header title="Disponibilités" />
    <div class="page pb-20">

      <!-- Navigation semaine -->
      <div class="flex items-center justify-between gap-2">
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white"
          aria-label="Semaine précédente" [disabled]="week() === 0" (click)="week.set(week() - 1)">
          <gg-icon name="back" [size]="20" />
        </button>
        <span class="chip on text-[13px]">{{ weekLabel() }}</span>
        <button class="flex size-11 items-center justify-center rounded-full border border-line-strong bg-white"
          aria-label="Semaine suivante" [disabled]="week() >= 6" (click)="week.set(week() + 1)">
          <gg-icon name="chevron" [size]="20" />
        </button>
      </div>

      <!-- Race -->
      <div class="mt-4">
        <gg-segmented [options]="breedOptions()" [(value)]="breedId" label="Race" />
      </div>

      <!-- Article (select filtré : seulement ceux qui ont du certain ou du prévu) -->
      @if (articleOptions().length) {
        <div class="mt-3">
          <label class="label" for="avail-article">Article</label>
          <select id="avail-article" class="field" [ngModel]="rowKey()" (ngModelChange)="rowKey.set($event)">
            @for (opt of articleOptions(); track opt.value) {
              <option [value]="opt.value">{{ opt.label }}</option>
            }
          </select>
        </div>
      }

      @if (q.isPending()) {
        <div class="mt-4"><gg-state kind="loading" /></div>

      } @else if (q.isError()) {
        <div class="mt-4"><gg-state kind="error" /></div>

      } @else if (!articleOptions().length) {
        <p class="mt-6 text-center text-[14px] text-detail">Aucun article disponible cette semaine.</p>

      } @else if (row(); as r) {

        <!-- Tableau certain / prévu / réservé -->
        <div class="card-flush mt-4">
          <div class="row !min-h-14">
            <span class="row-main">{{ stockLabel(r) }}</span>
            <b class="tnum">{{ r.certain }}</b>
          </div>
          <div class="row !min-h-14">
            <span class="row-main flex items-center gap-2">Prévus <gg-forecast /></span>
            <b class="tnum">≈ {{ r.forecast }}</b>
          </div>
          <div class="row !min-h-14 border-b-0">
            <span class="row-main">Réservés</span>
            <b class="tnum text-soon">− {{ r.reserved }}</b>
          </div>
        </div>

        <!-- Détail des réservations (toutes semaines, pour que la somme = Réservés) -->
        @if (reservationDetails().length) {
          <div class="mt-2 flex flex-wrap gap-2 px-1">
            @for (res of reservationDetails(); track res.code) {
              <span class="flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-medium"
                [class]="res.thisWeek ? 'bg-soon/15 text-soon' : 'bg-line-strong text-detail'">
                {{ res.customerName }}&nbsp;<b>{{ res.qty }}</b>
                @if (!res.thisWeek) {<span class="opacity-60">&nbsp;{{ fmt.day(res.wantedOn) }}</span>}
              </span>
            }
          </div>
        }

        <!-- Résumé disponible + prix -->
        <div class="card mt-3 grid grid-cols-2 gap-3"
          [class.!border-dashed]="r.includesForecast">
          <div>
            <p class="text-[13px] text-detail mb-1">Disponibles</p>
            <p class="tnum text-[36px] font-bold leading-none">
              @if (r.includesForecast) {<span class="text-forecast">≈ </span>}{{ r.available }}
            </p>
            @if (r.includesForecast) {
              <p class="text-[11px] text-forecast mt-1">dont prévisions</p>
            }
          </div>
          <div class="text-right">
            <p class="text-[13px] text-detail mb-1">Prix unitaire</p>
            @if (r.unitPriceMinor !== null) {
              <p class="tnum text-[22px] font-semibold leading-tight">{{ fmt.money(r.unitPriceMinor) }}</p>
              <p class="text-[12px] text-detail mt-0.5">{{ unitLabel(r) }}</p>
            } @else {
              <p class="text-[18px] text-detail font-medium">—</p>
              <p class="text-[12px] text-bad mt-0.5">Prix non défini</p>
            }
          </div>
        </div>

        @if (r.includesForecast) {
          <p class="hint mt-2 px-1">Une partie vient des éclosions prévues : à confirmer au client.</p>
        }

        <!-- Partager sur WhatsApp -->
        <a class="btn btn-outline mt-5 w-full" [href]="shareLink()" target="_blank" rel="noopener">
          <gg-icon name="share" [size]="18" />Partager sur WhatsApp
        </a>
      }
    </div>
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
  protected readonly weekEnd = computed<LocalDate>(() => addDays(this.date(), 6));

  protected readonly q = query<AvailabilityRow[]>(
    () => ['availability', this.breedId(), this.date()],
    () => (this.breedId() ? '/availability' : null),
    () => ({ breedId: this.breedId(), date: this.date() }),
  );

  private readonly openOrders = query<Order[]>(
    () => ['orders-open'],
    () => '/orders',
    () => ({ status: 'open' }),
  );

  protected readonly breedOptions = computed<Option<string | null>[]>(() =>
    (this.breeds.data() ?? []).map((b) => ({ value: b.id, label: b.name })),
  );

  /** Articles ayant au moins certain+forecast > 0 pour cette semaine. */
  protected readonly articleOptions = computed<Option<string>[]>(() =>
    (this.q.data() ?? [])
      .filter((r) => r.certain + r.forecast > 0)
      .map((r) => ({ value: r.ageBracketId ?? r.product, label: this.articleLabel(r) })),
  );

  protected readonly row = computed<AvailabilityRow | null>(() => {
    const data = this.q.data() ?? [];
    const key = this.rowKey();
    return data.find((r) => (r.ageBracketId ?? r.product) === key)
      ?? data.find((r) => r.certain + r.forecast > 0)
      ?? null;
  });

  /**
   * Détail des réservations ouvertes (toutes semaines) pour ce breed+bracket.
   * La somme des qty doit correspondre à r.reserved.
   */
  protected readonly reservationDetails = computed<Array<{ code: string; customerName: string; qty: number; wantedOn: string; thisWeek: boolean }>>(() => {
    const r = this.row();
    const bid = this.breedId();
    if (!r || !bid) return [];
    const from = this.date();
    const to = this.weekEnd();
    return (this.openOrders.data() ?? [])
      .flatMap((o) => {
        const qty = o.lines
          .filter((l) => l.breedId === bid && l.ageBracketId === r.ageBracketId && l.product === r.product)
          .reduce((s, l) => s + (l.quantity - l.delivered), 0);
        return qty > 0
          ? [{ code: o.code, customerName: o.customerName, qty, wantedOn: o.wantedOn, thisWeek: o.wantedOn >= from && o.wantedOn <= to }]
          : [];
      })
      .sort((a, b) => (a.wantedOn < b.wantedOn ? -1 : 1));
  });

  protected readonly weekLabel = computed(() =>
    `${this.fmt.day(this.date(), { relative: false })} – ${this.fmt.day(this.weekEnd(), { relative: false })}`,
  );

  protected readonly shareLink = computed(() => {
    const breed = this.breeds.data()?.find((b) => b.id === this.breedId())?.name ?? '';
    const lines = (this.q.data() ?? [])
      .filter((r) => r.available > 0)
      .map((r) => {
        const qty = `${r.includesForecast ? 'environ ' : ''}${r.available}`;
        const price = r.unitPriceMinor !== null ? ` à ${this.fmt.money(r.unitPriceMinor)}` : '';
        return `\u2022 ${this.articleLabel(r)} : ${qty}${price}`;
      });
    return whatsappLink(
      `${this.session.farm()?.name ?? ''} \u2014 ${breed}, semaine du ${this.weekLabel()}\n${lines.join('\n') || 'Plus rien de disponible cette semaine.'}`,
    );
  });

  stockLabel(r: AvailabilityRow): string {
    return r.product === 'BIRD' ? 'Nés en élevage' : 'En stock';
  }

  unitLabel(r: AvailabilityRow): string {
    return r.product === 'BIRD' ? 'le sujet' : "l'oeuf";
  }

  articleLabel(r: AvailabilityRow): string {
    if (r.product === 'BIRD') return r.label;
    if (r.product === 'HATCHING_EGG') return 'Oeufs a couver';
    return 'Oeufs de table';
  }

  constructor() {
    effect(() => {
      const b = this.breeds.data();
      if (b?.length && !this.breedId()) this.breedId.set(b[0]!.id);
    });
    effect(() => {
      this.breedId(); this.week();
      this.rowKey.set(null);
    });
  }
}
