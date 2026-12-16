import { Injectable } from '@nestjs/common';
import type { RearingLot as LotDto } from '@guettgui/contracts';
import { bracketFor, type LocalDate } from '@guettgui/domain';
import { Context } from '../../core/context';
import { fromLocal, toLocal } from '../../core/dates';
import { conflict, notFound } from '../../core/errors';
import { FarmTime } from '../../core/farm-time.service';
import { MetaService } from '../../core/meta.service';
import { PrismaService, type Db } from '../../core/prisma.service';
import { FlockPorts, type OngoingEpisodesFn, type ReservedFn } from './application/flock.ports';
import { FlockService } from './application/flock.service';
import { FlockView } from './application/flock.view';

export interface ActiveLotRef {
  id: string;
  code: string;
  breedId: string;
  hatchedOn: LocalDate;
  currentCount: number;
  healthAlert: boolean;
}

/** Ce que les autres modules (ventes, santé, tableau de bord, bilans) peuvent demander au module lots. */
@Injectable()
export class FlockFacade {
  constructor(
    private readonly prisma: PrismaService,
    private readonly service: FlockService,
    private readonly view: FlockView,
    private readonly ports: FlockPorts,
    private readonly meta: MetaService,
    private readonly time: FarmTime,
  ) {}

  private get db(): Db {
    return this.prisma as unknown as Db;
  }

  /** Lots actifs avec race, date d'éclosion, effectif actuel, code et alerte santé. */
  async activeLots(breedId?: string): Promise<ActiveLotRef[]> {
    const dtos = await this.activeLotDtos(breedId);
    return dtos.map((l) => ({ id: l.id, code: l.code, breedId: l.breedId, hatchedOn: l.hatchedOn, currentCount: l.current, healthAlert: l.healthAlert }));
  }

  /** DTO complets des lots actifs (même forme que GET /rearing-lots). */
  async activeLotDtos(breedId?: string): Promise<LotDto[]> {
    await this.meta.load();
    const rows = await this.prisma.rearingLot.findMany({ where: { farmId: Context.farmId(), status: 'ACTIVE', ...(breedId ? { breedId } : {}) } });
    return this.view.lots(this.db, rows, await this.time.today());
  }

  /** Tranches d'âge de l'élevage (1 jour, 1 semaine…), triées. */
  async brackets(): Promise<Array<{ id: string; code: string; label: string; minDays: number; maxDays: number | null }>> {
    return this.view.brackets(this.db);
  }

  /** Premier lot actif de la race, dans la tranche d'âge à la date, ayant au moins `quantity` sujets ; sinon null. */
  async pickLot(breedId: string, ageBracketId: string | null, quantity: number, date: LocalDate): Promise<string | null> {
    const brackets = await this.brackets();
    const rows = await this.prisma.rearingLot.findMany({ where: { farmId: Context.farmId(), status: 'ACTIVE', breedId, currentCount: { gte: quantity } }, orderBy: { hatchedOn: 'asc' } });
    return rows.find((l) => (bracketFor(brackets, toLocal(l.hatchedOn), date)?.id ?? null) === ageBracketId)?.id ?? null;
  }

  /** Livre `quantity` sujets d'un lot (décrément conditionnel + événement SALE, lot vidé = clôturé) ; 409 si l'effectif manque. */
  async deliverFromLot(db: Db, lotId: string, quantity: number, refId: string, date: LocalDate): Promise<void> {
    const l = (await db.rearingLot.findFirst({ where: { id: lotId, farmId: Context.farmId() } })) ?? notFound('Lot');
    if (l.currentCount < quantity) conflict('INSUFFICIENT_AVAILABLE', `${l.code} n’a que ${l.currentCount} sujets`);
    await this.service.decrement(db, l.id, quantity, date, 'SALE', null);
    void refId; // la référence de commande est portée par la livraison côté ventes (pas de colonne côté lot)
  }

  /** Codes des lots par id. */
  async lotLabels(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.rearingLot.findMany({ where: { farmId: Context.farmId(), id: { in: ids } }, select: { id: true, code: true } });
    return new Map(rows.map((r) => [r.id, r.code]));
  }

  /** Sujets mis en lot et morts par race, pour les lots éclos depuis `from` (bilans). */
  async mortalityByBreedSince(from: LocalDate, to?: LocalDate): Promise<Map<string, { initial: number; deaths: number }>> {
    const farmId = Context.farmId();
    const lots = await this.prisma.rearingLot.findMany({ where: { farmId, hatchedOn: { gte: fromLocal(from), ...(to ? { lte: fromLocal(to) } : {}) } }, select: { id: true, breedId: true, initialCount: true } });
    const deaths = await this.prisma.lotEvent.groupBy({ by: ['lotId'], where: { farmId, type: 'DEATH', lotId: { in: lots.map((l) => l.id) }, ...(to ? { date: { lte: fromLocal(to) } } : {}) }, _sum: { quantity: true } });
    const out = new Map<string, { initial: number; deaths: number }>();
    for (const l of lots) {
      const cur = out.get(l.breedId) ?? { initial: 0, deaths: 0 };
      cur.initial += l.initialCount;
      cur.deaths += deaths.find((d) => d.lotId === l.id)?._sum.quantity ?? 0;
      out.set(l.breedId, cur);
    }
    return out;
  }

  /**
   * Poussins vivants en phase démarrage (poussinière / BROODER) ou pas encore logés.
   * Les sujets transférés en croissance ou reproduction ne sont plus comptés comme "poussins".
   */
  async liveCount(): Promise<number> {
    const farmId = Context.farmId();
    const brooderIds = (await this.prisma.housing.findMany({ where: { farmId, kind: 'BROODER' }, select: { id: true } })).map((h) => h.id);
    const r = await this.prisma.rearingLot.aggregate({
      where: { farmId, status: 'ACTIVE', OR: [{ housingId: null }, { housingId: { in: brooderIds } }] },
      _sum: { currentCount: true },
    });
    return r._sum.currentCount ?? 0;
  }

  /** Branche le calcul des sujets réservés par lot — fourni par le module ventes. */
  registerReservations(fn: ReservedFn): void {
    this.ports.reserved = fn;
  }

  /** Branche la liste des lots ayant un épisode de santé en cours (remplace la lecture par défaut via la façade santé). */
  registerOngoingEpisodes(fn: OngoingEpisodesFn): void {
    this.ports.ongoingEpisodes = fn;
  }
}
