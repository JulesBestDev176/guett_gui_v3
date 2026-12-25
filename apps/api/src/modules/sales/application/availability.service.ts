import { Injectable } from '@nestjs/common';
import type { AvailabilityRow, IncubationBatch, ProductKind } from '@guettgui/contracts';
import { availability, birdReservations, bracketFor, diffDays, eggAvailability, isValidForIncubation, resolvePrice, type LocalDate, type PriceItem, type ReservationLine, type Sex } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { toLocal } from '../../../core/dates';
import { FarmTime } from '../../../core/farm-time.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { BreedingFacade } from '../../breeding/facade';
import { EggsFacade } from '../../eggs/facade';
import { FlockFacade, type ActiveLotRef } from '../../flock/facade';
import { HatcheryFacade } from '../../hatchery/facade';
import { CLOSED_ORDER } from './sales.view';

/** Éclosion d'un chargement : la première notée, sinon celle prévue au calendrier. */
export const birthOf = (b: IncubationBatch): LocalDate => (b.hatches.map((h) => h.date).sort()[0] ?? b.calendar.hatchStartOn) as LocalDate;

/** Disponibilités et prix : certain + prévu − réservé (R-V-3, R-V-4, R-V-11), prix de la grille (R-V-1). */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly time: FarmTime,
    private readonly breeding: BreedingFacade,
    private readonly eggs: EggsFacade,
    private readonly flock: FlockFacade,
    private readonly hatchery: HatcheryFacade,
  ) {}

  /** Grille de prix de l'élevage, au format du domaine. */
  async priceItems(db: Db | PrismaService = this.prisma): Promise<PriceItem[]> {
    const rows = await db.priceListItem.findMany({ where: { farmId: Context.farmId() } });
    return rows.map((p) => ({ breedId: p.breedId, product: p.product, ageBracketId: p.ageBracketId, sex: p.sex, unitPriceMinor: p.unitPriceMinor, validFrom: toLocal(p.validFrom), validTo: toLocal(p.validTo) }));
  }

  /** Prix unitaire applicable (race puis « toutes races », sexe puis « mixte ») ; null si aucun. */
  async priceOf(q: { breedId: string; product: ProductKind; ageBracketId: string | null; sex: Sex; on: LocalDate }, db: Db | PrismaService = this.prisma): Promise<number | null> {
    return resolvePrice(await this.priceItems(db), q)?.unitPriceMinor ?? null;
  }

  /** Lignes réservées (commandes ouvertes, non encore livrées) d'une race, avec l'éclosion de leur source. */
  private async reservations(db: Db | PrismaService, breedId: string, lots: ActiveLotRef[], batches: IncubationBatch[]): Promise<ReservationLine[]> {
    const lines = await db.orderLine.findMany({
      where: { farmId: Context.farmId(), breedId, order: { status: { notIn: [...CLOSED_ORDER] } } },
      include: { deliveryLineByOrderLineId: { select: { quantity: true } } },
    });
    // Un chargement déjà clos garde ses réservations : ses poussins sont passés dans un lot de même éclosion.
    const batchIds = [...new Set(lines.flatMap((l) => (l.reservedKind === 'BATCH' && l.reservedRef ? [l.reservedRef] : [])))];
    const info = await this.hatchery.batchesInfo(batchIds, db);
    const hatchedOn = (kind: string | null, ref: string | null): LocalDate | null => {
      if (kind === 'LOT') return lots.find((x) => x.id === ref)?.hatchedOn ?? null;
      if (kind === 'BATCH' && ref) return info.get(ref)?.firstHatchOn ?? (batches.find((b) => b.id === ref)?.calendar.hatchStartOn as LocalDate | undefined) ?? null;
      return null;
    };
    return lines.map((l) => ({
      id: l.id, product: l.product, ageBracketId: l.ageBracketId, kind: l.reservedKind, hatchedOn: hatchedOn(l.reservedKind, l.reservedRef),
      remaining: l.quantity - l.deliveryLineByOrderLineId.reduce((s, d) => s + d.quantity, 0),
    }));
  }

  /** Disponibilités d'une race à une date, par tranche d'âge (sujets) puis œufs à couver et à manger. */
  async availabilityFor(breedId: string, on: LocalDate, db: Db | PrismaService = this.prisma): Promise<AvailabilityRow[]> {
    const today = await this.time.today();
    const [brackets, lots, batches, prices, settings, stock, layingPerDay] = await Promise.all([
      this.flock.brackets(),
      this.flock.activeLots(breedId),
      this.hatchery.openBatches(breedId),
      this.priceItems(db),
      this.breeding.settings(),
      this.eggs.inStock(breedId),
      this.eggs.layingPerDay(breedId),
    ]);
    const reservations = await this.reservations(db, breedId, lots, batches);
    const taken = (lines: ReservationLine[]) => lines.reduce((a, l) => a + l.remaining, 0);
    const ids = (lines: ReservationLine[]) => lines.map((l) => l.id);
    const priceOf = (product: ProductKind, ageBracketId: string | null) => resolvePrice(prices, { breedId, product, ageBracketId, sex: 'MIXED', on })?.unitPriceMinor ?? null;
    const rows: AvailabilityRow[] = [];
    for (const br of brackets) {
      // Certain : sujets vivants des lots qui auront cet âge à la date, plus les poussins prêts à sortir.
      const certain = lots.filter((l) => bracketFor(brackets, l.hatchedOn, on)?.id === br.id).reduce((a, l) => a + l.currentCount, 0)
        + batches.filter((b) => b.readyToTransfer > 0).reduce((a, b) => a + (bracketFor(brackets, birthOf(b), on)?.id === br.id ? b.readyToTransfer : 0), 0);
      // Prévu : éclosions à venir (chargements en incubation sans éclosion) qui auront cet âge.
      const forecast = batches
        .filter((b) => b.status === 'INCUBATING' && b.hatched === 0)
        .filter((b) => { const hatchOn = b.calendar.hatchStartOn as LocalDate; return hatchOn <= on && bracketFor(brackets, hatchOn, on)?.id === br.id; })
        .reduce((a, b) => a + (b.expectedChicks?.value ?? 0), 0);
      const held = birdReservations(reservations, brackets, br.id, on);
      rows.push({ breedId, product: 'BIRD', ageBracketId: br.id, label: br.label, ...availability(certain, forecast, taken(held)), reservedLineIds: ids(held), unitPriceMinor: priceOf('BIRD', br.id) });
    }
    const hatchable = stock.filter((c) => isValidForIncubation(c.date, on, c.fertility, settings)).reduce((a, c) => a + c.available, 0);
    const days = Math.max(0, diffDays(on, today));
    const layingForecast = Math.floor(layingPerDay * Math.min(days, settings.hatchingMaxAgeDays));
    const eggLines = (product: ProductKind) => reservations.filter((l) => l.product === product && l.kind !== 'WAITLIST' && l.remaining > 0);
    const [hatchingLines, tableLines] = [eggLines('HATCHING_EGG'), eggLines('TABLE_EGG')];
    const eggs = eggAvailability({ stock: stock.reduce((a, c) => a + c.available, 0), hatchable, layingForecast, reservedHatching: taken(hatchingLines), reservedTable: taken(tableLines) });
    rows.push({ breedId, product: 'HATCHING_EGG', ageBracketId: null, label: 'Œufs à couver', ...eggs.hatching, reservedLineIds: ids(hatchingLines), unitPriceMinor: priceOf('HATCHING_EGG', null) });
    rows.push({ breedId, product: 'TABLE_EGG', ageBracketId: null, label: 'Œufs à manger', ...eggs.table, reservedLineIds: ids(tableLines), unitPriceMinor: priceOf('TABLE_EGG', null) });
    return rows;
  }
}
