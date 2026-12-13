import { Injectable } from '@nestjs/common';
import type { AvailabilityRow, ProductKind } from '@guettgui/contracts';
import { availability, bracketFor, diffDays, isValidForIncubation, resolvePrice, type LocalDate, type PriceItem, type Sex } from '@guettgui/domain';
import { Context } from '../../../core/context';
import { toLocal } from '../../../core/dates';
import { FarmTime } from '../../../core/farm-time.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { BreedingFacade } from '../../breeding/facade';
import { EggsFacade } from '../../eggs/facade';
import { FlockFacade } from '../../flock/facade';
import { HatcheryFacade } from '../../hatchery/facade';
import { CLOSED_ORDER } from './sales.view';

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

  /** Quantités réservées (commandes ouvertes, non encore livrées) d'une race, par produit et tranche. */
  private async reserved(db: Db | PrismaService, breedId: string): Promise<(product: ProductKind, bracketId: string | null) => number> {
    const lines = await db.orderLine.findMany({
      where: { farmId: Context.farmId(), breedId, order: { status: { notIn: [...CLOSED_ORDER] } } },
      include: { deliveryLineByOrderLineId: { select: { quantity: true } } },
    });
    return (product, bracketId) => lines
      .filter((l) => l.product === product && l.ageBracketId === bracketId)
      .reduce((a, l) => a + l.quantity - l.deliveryLineByOrderLineId.reduce((s, d) => s + d.quantity, 0), 0);
  }

  /** Disponibilités d'une race à une date, par tranche d'âge (sujets) puis œufs à couver et à manger. */
  async availabilityFor(breedId: string, on: LocalDate, db: Db | PrismaService = this.prisma): Promise<AvailabilityRow[]> {
    const today = await this.time.today();
    const [brackets, lots, batches, reservedOf, prices, settings, stock, layingPerDay] = await Promise.all([
      this.flock.brackets(),
      this.flock.activeLots(breedId),
      this.hatchery.openBatches(breedId),
      this.reserved(db, breedId),
      this.priceItems(db),
      this.breeding.settings(),
      this.eggs.inStock(breedId),
      this.eggs.layingPerDay(breedId),
    ]);
    const priceOf = (product: ProductKind, ageBracketId: string | null) => resolvePrice(prices, { breedId, product, ageBracketId, sex: 'MIXED', on })?.unitPriceMinor ?? null;
    const rows: AvailabilityRow[] = [];
    for (const br of brackets) {
      // Certain : sujets vivants des lots qui auront cet âge à la date, plus les poussins prêts à sortir.
      const certain = lots.filter((l) => bracketFor(brackets, l.hatchedOn, on)?.id === br.id).reduce((a, l) => a + l.currentCount, 0)
        + batches.filter((b) => b.readyToTransfer > 0).reduce((a, b) => a + (bracketFor(brackets, today, on)?.id === br.id ? b.readyToTransfer : 0), 0);
      // Prévu : éclosions à venir (chargements en incubation sans éclosion) qui auront cet âge.
      const forecast = batches
        .filter((b) => b.status === 'INCUBATING' && b.hatched === 0)
        .filter((b) => { const hatchOn = b.calendar.hatchStartOn as LocalDate; return hatchOn <= on && bracketFor(brackets, hatchOn, on)?.id === br.id; })
        .reduce((a, b) => a + (b.expectedChicks?.value ?? 0), 0);
      rows.push({ breedId, product: 'BIRD', ageBracketId: br.id, label: br.label, ...availability(certain, forecast, reservedOf('BIRD', br.id)), unitPriceMinor: priceOf('BIRD', br.id) });
    }
    const hatchable = stock.filter((c) => isValidForIncubation(c.date, on, c.fertility, settings)).reduce((a, c) => a + c.available, 0);
    const days = Math.max(0, diffDays(on, today));
    const layingForecast = Math.floor(layingPerDay * Math.min(days, settings.hatchingMaxAgeDays));
    rows.push({ breedId, product: 'HATCHING_EGG', ageBracketId: null, label: 'Œufs à couver', ...availability(hatchable, layingForecast, reservedOf('HATCHING_EGG', null)), unitPriceMinor: priceOf('HATCHING_EGG', null) });
    const table = stock.reduce((a, c) => a + c.available, 0);
    rows.push({ breedId, product: 'TABLE_EGG', ageBracketId: null, label: 'Œufs à manger', ...availability(table, 0, reservedOf('TABLE_EGG', null)), unitPriceMinor: priceOf('TABLE_EGG', null) });
    return rows;
  }
}
