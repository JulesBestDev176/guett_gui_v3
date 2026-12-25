import type { PageWindow } from '../../../core/pagination';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import type {
  AgeBracketDto, AgeBracketInput, AvailabilityRow, Customer as CustomerDto, CustomerInput, DeliveryInput, Order as OrderDto, OrderInput, PaymentInput, PriceInput, PriceItemDto, ProductKind, QuickSaleInput,
} from '@guettgui/contracts';
import { addDays, bracketFor, orderStatusFromDeliveries, type LocalDate } from '@guettgui/domain';
import { AuditService, created, touched, type Change } from '../../../core/audit.service';
import { Context } from '../../../core/context';
import { fromLocal } from '../../../core/dates';
import { conflict, notFound, unprocessable } from '../../../core/errors';
import { FarmTime } from '../../../core/farm-time.service';
import { checkVersion, MetaService } from '../../../core/meta.service';
import { PrismaService, type Db } from '../../../core/prisma.service';
import { SequenceService } from '../../../core/sequence.service';
import type { Prisma } from '../../../generated/prisma/client';
import { BreedingFacade } from '../../breeding/facade';
import { EggsFacade } from '../../eggs/facade';
import { FlockFacade } from '../../flock/facade';
import { HatcheryFacade } from '../../hatchery/facade';
import { HealthFacade } from '../../health/facade';
import { IdentityFacade } from '../../identity/facade';
import { AvailabilityService, birthOf } from './availability.service';
import { CLOSED_ORDER, deliveredOfLine, ORDER_INCLUDE, orderTotals, SalesView, type OrderFull } from './sales.view';

/** Nom du client utilisé pour les ventes rapides sans client choisi. */
const WALK_IN_CUSTOMER = 'Client de passage';
const ANONYMIZED_NAME = 'Client anonymisé';
const REFUND_REASON = 'Remboursement';
const ORDER_GROUPS: Record<string, string[]> = { open: ['DRAFT', 'RESERVED', 'CONFIRMED', 'PARTIALLY_DELIVERED'], done: ['DELIVERED'], cancelled: ['CANCELLED'] };

@Injectable()
export class SalesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly view: SalesView,
    private readonly meta: MetaService,
    private readonly audit: AuditService,
    private readonly time: FarmTime,
    private readonly seq: SequenceService,
    private readonly avail: AvailabilityService,
    private readonly identity: IdentityFacade,
    private readonly breeding: BreedingFacade,
    private readonly eggs: EggsFacade,
    private readonly flock: FlockFacade,
    private readonly hatchery: HatcheryFacade,
    private readonly health: HealthFacade,
  ) {}

  onModuleInit(): void {
    // Les lots affichent les sujets réservés par les commandes ouvertes (R-V-3).
    this.flock.registerReservations((lotIds) => this.reservedByLot(lotIds));
    // Les chargements affichent les poussins déjà réservés (commandes RESERVED non livrées).
    this.hatchery.registerReservedByBatch((batchIds) => this.reservedByBatch(batchIds));
  }

  /** Sujets réservés et pas encore livrés, par chargement (commandes ni annulées ni livrées). */
  async reservedByBatch(batchIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (batchIds.length === 0) return out;
    const lines = await this.prisma.orderLine.findMany({
      where: { farmId: Context.farmId(), reservedKind: 'BATCH', reservedRef: { in: batchIds }, order: { status: { notIn: [...CLOSED_ORDER] } } },
      include: { deliveryLineByOrderLineId: { select: { quantity: true } } },
    });
    for (const l of lines) {
      const rest = l.quantity - l.deliveryLineByOrderLineId.reduce((a, d) => a + d.quantity, 0);
      out.set(l.reservedRef!, (out.get(l.reservedRef!) ?? 0) + rest);
    }
    return out;
  }

  /** Sujets réservés et pas encore livrés, par lot (commandes ni annulées ni livrées). */
  async reservedByLot(lotIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (lotIds.length === 0) return out;
    const lines = await this.prisma.orderLine.findMany({
      where: { farmId: Context.farmId(), reservedKind: 'LOT', reservedRef: { in: lotIds }, order: { status: { notIn: [...CLOSED_ORDER] } } },
      include: { deliveryLineByOrderLineId: { select: { quantity: true } } },
    });
    for (const l of lines) {
      const rest = l.quantity - l.deliveryLineByOrderLineId.reduce((a, d) => a + d.quantity, 0);
      out.set(l.reservedRef!, (out.get(l.reservedRef!) ?? 0) + rest);
    }
    return out;
  }

  // ---------------- Clients ----------------

  async customers(q: string | undefined, window?: PageWindow): Promise<CustomerDto[]> {
    await this.meta.load();
    const term = (q ?? '').trim().toLowerCase();
    if (window) {
      const rows = await this.prisma.customer.findMany({
        where: { farmId: Context.farmId(), anonymized: false,
          ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { phone: { contains: term } }] } : {}) },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...window,
      });
      return this.view.customers(this.prisma, rows);
    }
    const rows = await this.prisma.customer.findMany({ where: { farmId: Context.farmId(), anonymized: false } });
    const kept = rows.filter((c) => !term || c.name.toLowerCase().includes(term) || (c.phone ?? '').includes(term));
    return (await this.view.customers(this.prisma, kept)).sort((a, b) => a.name.localeCompare(b.name));
  }

  async customer(id: string, includeOrders = true): Promise<CustomerDto & { orders: OrderDto[] }> {
    await this.meta.load();
    const c = await this.findCustomer(this.prisma, id);
    const [dto] = await this.view.customers(this.prisma, [c]);
    return { ...dto!, orders: includeOrders ? await this.customerOrders(id) : [] };
  }

  async customerOrders(id: string, window?: PageWindow): Promise<OrderDto[]> {
    await this.meta.load();
    const orders = await this.prisma.order.findMany({
      where: { farmId: Context.farmId(), customerId: id }, include: ORDER_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...window,
    });
    return this.view.orders(this.prisma, orders, await this.time.today());
  }

  async createCustomer(i: CustomerInput): Promise<CustomerDto> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const phone = i.phone ? await this.phone(db, i.phone) : null;
      if (phone && (await db.customer.findFirst({ where: { farmId: Context.farmId(), phone } }))) conflict('VALIDATION_FAILED', 'Un client a déjà ce numéro');
      if (i.channelId) await this.requireChannel(db, i.channelId);
      const c = await db.customer.create({ data: { ...created(), name: i.name, phone, zone: i.zone ?? null, channelId: i.channelId ?? null, notes: i.notes ?? null } });
      await this.audit.log(db, { entityType: 'Customer', entityId: c.id, summary: `a ajouté le client ${c.name}`, route: `/clients/${c.id}` });
      return c;
    });
    return (await this.view.customers(this.prisma, [row]))[0]!;
  }

  async updateCustomer(id: string, i: Partial<CustomerInput>): Promise<CustomerDto> {
    await this.meta.load();
    const row = await this.prisma.tx(async (db) => {
      const c = await this.findCustomer(db, id);
      checkVersion(c);
      const phone = i.phone ? await this.phone(db, i.phone) : c.phone;
      if (phone && phone !== c.phone && (await db.customer.findFirst({ where: { farmId: Context.farmId(), phone, id: { not: c.id } } }))) conflict('VALIDATION_FAILED', 'Un client a déjà ce numéro');
      if (i.channelId) await this.requireChannel(db, i.channelId);
      const next = { name: i.name ?? c.name, phone, zone: i.zone ?? c.zone, channelId: i.channelId ?? c.channelId, notes: i.notes ?? c.notes };
      const changes: Change[] = (Object.keys(next) as Array<keyof typeof next>).filter((k) => next[k] !== c[k]).map((k) => ({ field: k, before: c[k], after: next[k] }));
      const r = await db.customer.updateMany({ where: { id: c.id, farmId: Context.farmId(), version: c.version }, data: { ...next, ...touched() } });
      if (r.count !== 1) conflict('VERSION_CONFLICT', 'Quelqu’un a modifié cette fiche entre-temps');
      await this.audit.log(db, { entityType: 'Customer', entityId: c.id, summary: `a modifié la fiche de ${next.name}`, route: `/clients/${c.id}`, action: 'UPDATE', changes });
      return this.findCustomer(db, c.id);
    });
    return (await this.view.customers(this.prisma, [row]))[0]!;
  }

  /** Anonymisation : données personnelles effacées, historique de ventes conservé (pas de suppression physique). */
  async anonymize(id: string): Promise<{ ok: true }> {
    await this.prisma.tx(async (db) => {
      const c = await this.findCustomer(db, id);
      await db.customer.update({ where: { id: c.id }, data: { name: ANONYMIZED_NAME, phone: null, zone: null, notes: null, anonymized: true, ...touched() } });
      await this.audit.log(db, { entityType: 'Customer', entityId: c.id, summary: 'a anonymisé un client', route: null, action: 'UPDATE' });
    });
    return { ok: true };
  }

  // ---------------- Prix et disponibilités ----------------

  async brackets(): Promise<AgeBracketDto[]> {
    return (await this.flock.brackets()).map((b) => ({ id: b.id, code: b.code, label: b.label, minDays: b.minDays, maxDays: b.maxDays }));
  }

  async createAgeBracket(i: AgeBracketInput): Promise<AgeBracketDto> {
    const farmId = Context.farmId();
    return this.prisma.tx(async (db) => {
      const existing = await db.ageBracket.findFirst({ where: { farmId, code: i.code } });
      if (existing) conflict('DUPLICATE_BRACKET', `La tranche « ${i.label} » existe déjà.`);
      const b = await db.ageBracket.create({
        data: { ...created(), farmId, code: i.code, label: i.label, minDays: i.minDays, maxDays: i.maxDays, sort: i.minDays },
      });
      return { id: b.id, code: b.code, label: b.label, minDays: b.minDays, maxDays: b.maxDays };
    });
  }

  async deleteAgeBracket(id: string): Promise<void> {
    const farmId = Context.farmId();
    await this.prisma.tx(async (db) => {
      const b = await db.ageBracket.findFirst({ where: { id, farmId } });
      if (!b) notFound('Tranche d\u2019\u00e2ge');
      await db.ageBracket.delete({ where: { id } });
    });
  }

  async deletePrice(id: string): Promise<void> {
    const farmId = Context.farmId();
    await this.prisma.tx(async (db) => {
      const p = await db.priceListItem.findFirst({ where: { id, farmId } });
      if (!p) notFound('Prix');
      await db.priceListItem.delete({ where: { id } });
    });
  }

  async prices(): Promise<PriceItemDto[]> {
    await this.meta.load();
    const today = await this.time.today();
    const rows = await this.prisma.priceListItem.findMany({ where: { farmId: Context.farmId(), OR: [{ validTo: null }, { validTo: { gte: fromLocal(today) } }] }, orderBy: { createdAt: 'asc' } });
    return rows.map((p) => this.view.price(p));
  }

  /** R-V-1 : le nouveau prix ferme l'ancien la veille ; les commandes gardent leur prix (copié). */
  async createPrice(i: PriceInput): Promise<PriceItemDto> {
    await this.meta.load();
    const farmId = Context.farmId();
    const row = await this.prisma.tx(async (db) => {
      if (i.breedId) await this.breeding.breed(db, i.breedId);
      if (i.ageBracketId) await this.requireBracket(i.ageBracketId);
      await db.priceListItem.updateMany({
        where: { farmId, breedId: i.breedId, product: i.product, ageBracketId: i.ageBracketId, sex: i.sex, validTo: null },
        data: { validTo: fromLocal(addDays(i.validFrom as LocalDate, -1)), ...touched() },
      });
      const p = await db.priceListItem.create({ data: { ...created(), breedId: i.breedId, product: i.product, ageBracketId: i.ageBracketId, sex: i.sex, unitPriceMinor: i.unitPriceMinor, validFrom: fromLocal(i.validFrom), validTo: null } });
      await this.audit.log(db, { entityType: 'PriceItem', entityId: p.id, summary: 'a changé un prix', route: '/ventes/prix', action: 'UPDATE' });
      return p;
    });
    return this.view.price(row);
  }

  async availability(breedId: string | undefined, date: string | undefined): Promise<AvailabilityRow[]> {
    const on = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : await this.time.today()) as LocalDate;
    let id = breedId;
    if (id) await this.breeding.breed(this.prisma, id);
    else id = (await this.breeding.breeds())[0]?.id;
    if (!id) return [];
    return this.avail.availabilityFor(id, on);
  }

  async price(q: { breedId?: string; product?: string; ageBracketId?: string; date?: string }): Promise<{ unitPriceMinor: number | null }> {
    const product = (['BIRD', 'HATCHING_EGG', 'TABLE_EGG'].includes(q.product ?? '') ? q.product : 'BIRD') as ProductKind;
    const on = (q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : await this.time.today()) as LocalDate;
    return { unitPriceMinor: await this.avail.priceOf({ breedId: q.breedId ?? '', product, ageBracketId: q.ageBracketId || null, sex: 'MIXED', on }) };
  }

  // ---------------- Commandes ----------------

  async orders(status: string | undefined, window?: PageWindow): Promise<OrderDto[]> {
    await this.meta.load();
    const statuses = status ? (ORDER_GROUPS[status] ?? [status]) : null;
    const rows = await this.prisma.order.findMany({
      where: { farmId: Context.farmId(), ...(statuses ? { status: { in: statuses as Prisma.EnumOrderStatusFilter['in'] } } : {}) },
      include: ORDER_INCLUDE,
      orderBy: [{ wantedOn: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      ...window,
    });
    return this.view.orders(this.prisma, rows, await this.time.today());
  }

  async order(id: string): Promise<OrderDto> {
    await this.meta.load();
    return this.orderDto(this.prisma, id);
  }

  /** Prise de commande : prix copié (R-V-1, R-T-9), réservation sur la source la plus sûre (lot, chargement, liste d'attente). */
  async createOrder(i: OrderInput): Promise<OrderDto> {
    await this.meta.load();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      // Les disponibilités se lisent puis se réservent : on sérialise les réservations d'un même élevage
      // (verrou de transaction) pour que deux commandes simultanées ne réservent jamais le même sujet (R-V-3).
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'orders:' + Context.farmId()}))`;
      const customerId = await this.resolveCustomer(db, i);
      const brackets = await this.flock.brackets();
      for (const l of i.lines) {
        await this.breeding.breed(db, l.breedId);
        if (l.ageBracketId && !brackets.some((b) => b.id === l.ageBracketId)) notFound('Tranche d’âge');
      }
      if (i.deposit && i.deposit.amountMinor > 0) await this.requireMethod(db, i.deposit.methodId);
      const code = await this.nextCode(db, today);
      const o = await db.order.create({ data: { ...created(), code, customerId, status: 'RESERVED', wantedOn: fromLocal(i.wantedOn), notes: i.notes ?? null, quickSale: false } });
      const wantedOn = i.wantedOn as LocalDate;
      for (const l of i.lines) {
        const price = l.unitPriceMinor ?? (await this.avail.priceOf({ breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, sex: l.sex, on: wantedOn }, db));
        if (price === undefined || price === null) unprocessable('VALIDATION_FAILED', 'Aucun prix défini pour cet article');
        const rows = await this.avail.availabilityFor(l.breedId, wantedOn, db);
        const free = (product: ProductKind) => rows.find((x) => x.product === product && x.ageBracketId === l.ageBracketId)?.available ?? 0;
        // Un œuf bon à couver peut toujours être mangé : le stock présent à couver complète les œufs à manger (R-V-11).
        const hatching = rows.find((x) => x.product === 'HATCHING_EGG');
        const spare = l.product === 'TABLE_EGG' && hatching ? Math.max(0, hatching.available - hatching.forecast) : 0;
        const enough = free(l.product) + spare >= l.quantity;
        let reservedKind: 'LOT' | 'BATCH' | 'EGGS' | 'WAITLIST' = enough ? 'EGGS' : 'WAITLIST';
        let reservedRef: string | null = null;
        if (l.product === 'BIRD' && enough) {
          const openBatches = await this.hatchery.openBatches(l.breedId);
          // Seulement une source qui aura l'âge demandé à la date voulue (R-V-2).
          const candidates = openBatches.filter((b) => (b.readyToTransfer > 0 || (b.status === 'INCUBATING' && b.hatched === 0)) && bracketFor(brackets, birthOf(b), wantedOn)?.id === l.ageBracketId);
          // Priorité au chargement qui sort ce jour-là : le client a choisi des poussins à venir.
          const batchOnDate = candidates.find((b) => b.status === 'INCUBATING' && b.calendar.transferOn === wantedOn);
          if (batchOnDate) {
            reservedKind = 'BATCH';
            reservedRef = batchOnDate.id;
          } else {
            const lot = (await this.flock.activeLots(l.breedId)).find((x) => bracketFor(brackets, x.hatchedOn, wantedOn)?.id === l.ageBracketId);
            const batch = candidates[0];
            reservedKind = lot ? 'LOT' : batch ? 'BATCH' : 'WAITLIST';
            reservedRef = lot?.id ?? batch?.id ?? null;
          }
        }
        if (reservedKind === 'LOT' && reservedRef) await this.assertNoWithdrawal(db, reservedRef, wantedOn);
        await db.orderLine.create({ data: { farmId: Context.farmId(), orderId: o.id, breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, sex: l.sex, quantity: l.quantity, unitPriceMinor: price, reservedKind, reservedRef } });
      }
      if (i.deposit && i.deposit.amountMinor > 0) {
        await db.payment.create({ data: { ...created(), customerId, orderId: o.id, date: fromLocal(today), amountMinor: i.deposit.amountMinor, methodId: i.deposit.methodId, reference: i.deposit.reference ?? null } });
      }
      const name = (await db.customer.findFirst({ where: { id: customerId, farmId: Context.farmId() }, select: { name: true } }))?.name ?? '';
      await this.audit.log(db, { entityType: 'Order', entityId: o.id, summary: `a pris une commande de ${name}`, route: `/ventes/commandes/${o.id}` });
      return this.orderDto(db, o.id, today);
    });
  }

  async addPayment(id: string, i: PaymentInput): Promise<OrderDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      const o = await this.findOrder(db, id);
      await this.requireMethod(db, i.methodId);
      await db.payment.create({ data: { ...created(), customerId: o.customerId, orderId: o.id, date: fromLocal(i.date), amountMinor: i.amountMinor, methodId: i.methodId, reference: i.reference ?? null } });
      await this.audit.log(db, { entityType: 'Payment', entityId: o.id, summary: `a reçu ${await this.identity.formatMoney(i.amountMinor, db)} de ${o.customer.name}`, route: `/ventes/commandes/${o.id}` });
      return this.orderDto(db, o.id);
    });
  }

  /** Annulation d'un paiement : marqué annulé avec motif, jamais supprimé (R-T-3). */
  async cancelPayment(id: string, reason: string | null): Promise<{ ok: true }> {
    await this.prisma.tx(async (db) => {
      const p = (await db.payment.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Paiement');
      await db.payment.updateMany({ where: { id: p.id, farmId: Context.farmId(), cancelledAt: null }, data: { cancelledAt: this.time.now(), cancelReason: reason, ...touched() } });
      await this.audit.log(db, { entityType: 'Payment', entityId: p.orderId ?? p.id, summary: 'a annulé un paiement', route: p.orderId ? `/ventes/commandes/${p.orderId}` : null, action: 'UPDATE', reason });
    });
    return { ok: true };
  }

  /** Livraison (R-V-5, R-V-6, R-V-12) : livré ≤ commandé, sortie des sujets / œufs par écriture conditionnelle. */
  async deliver(id: string, i: DeliveryInput): Promise<OrderDto> {
    await this.meta.load();
    return this.prisma.tx(async (db) => {
      await this.lockOrder(db, id);
      const o = await this.findOrder(db, id);
      if ((CLOSED_ORDER as readonly string[]).includes(o.status)) conflict('VALIDATION_FAILED', 'Commande terminée');
      const out: Array<{ orderLineId: string; quantity: number; lotId: string | null }> = [];
      for (const x of i.lines) {
        const line = o.orderLineByOrderId.find((l) => l.id === x.lineId) ?? notFound('Ligne');
        const already = deliveredOfLine(line) + out.filter((d) => d.orderLineId === line.id).reduce((a, d) => a + d.quantity, 0);
        if (already + x.quantity > line.quantity) unprocessable('VALIDATION_FAILED', 'Plus que la quantité commandée');
        out.push({ orderLineId: line.id, quantity: x.quantity, lotId: await this.deliverLine(db, line, x.quantity, i.date as LocalDate, null) });
      }
      await this.createDelivery(db, o.id, i.date, out);
      const fresh = await this.findOrder(db, o.id);
      const status = orderStatusFromDeliveries(fresh.orderLineByOrderId.map((l) => ({ ordered: l.quantity, delivered: deliveredOfLine(l) })), o.status);
      await db.order.update({ where: { id: o.id }, data: { status, ...touched() } });
      await this.audit.log(db, { entityType: 'Delivery', entityId: o.id, summary: `a livré la commande ${o.code}`, route: `/ventes/commandes/${o.id}`, action: 'ACTION', changes: status !== o.status ? [{ field: 'status', before: o.status, after: status }] : [] });
      return this.orderDto(db, o.id);
    });
  }

  /** R-V-7 : annulation — réservations libérées ; acompte gardé en avoir ou remboursé (choix explicite). */
  async cancelOrder(id: string, i: { reason: string; refund: boolean }): Promise<OrderDto> {
    await this.meta.load();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      await this.lockOrder(db, id);
      const o = await this.findOrder(db, id);
      // Les ventes rapides (quickSale) peuvent être annulées même livrées ; les commandes classiques livrées, non.
      if (o.status === 'DELIVERED' && !o.quickSale) conflict('VALIDATION_FAILED', 'Commande déjà livrée');
      // Reversal des livraisons : restituer les sujets aux lots et les œufs au stock.
      if (['PARTIALLY_DELIVERED', 'DELIVERED'].includes(o.status)) {
        await this.reverseDeliveries(db, o.id, o.code, today);
      }
      await db.order.update({ where: { id: o.id }, data: { status: 'CANCELLED', cancelReason: i.reason, ...touched() } });
      if (i.refund && orderTotals(o).paidMinor > 0) {
        // Le schéma interdit les montants négatifs (CHECK amount_minor > 0) : le remboursement annule
        // les paiements de la commande (motif « Remboursement ») au lieu d'ajouter un paiement négatif.
        await db.payment.updateMany({ where: { farmId: Context.farmId(), orderId: o.id, cancelledAt: null }, data: { cancelledAt: this.time.now(), cancelReason: REFUND_REASON, ...touched() } });
      }
      await this.audit.log(db, { entityType: 'Order', entityId: o.id, summary: `a annulé la commande ${o.code}`, route: `/ventes/commandes/${o.id}`, action: 'UPDATE', reason: i.reason, changes: [{ field: 'status', before: o.status, after: 'CANCELLED' }] });
      return this.orderDto(db, o.id);
    });
  }

  /** Restitue les sujets livrés à leurs lots (ADJUSTMENT) et les œufs à leur collecte (suppression des mouvements). */
  private async reverseDeliveries(db: Db, orderId: string, orderCode: string, today: LocalDate): Promise<void> {
    const farmId = Context.farmId();
    // Lots : chaque ligne de livraison avec un lot reçoit un événement ADJUSTMENT +qty.
    const deliveries = await db.delivery.findMany({
      where: { orderId },
      include: {
        deliveryLineByDeliveryId: {
          include: { orderLine: { select: { product: true } } },
        },
      },
    });
    for (const d of deliveries) {
      for (const dl of d.deliveryLineByDeliveryId) {
        if (dl.orderLine.product === 'BIRD' && dl.lotId) {
          await db.rearingLot.updateMany({ where: { id: dl.lotId, farmId }, data: { currentCount: { increment: dl.quantity }, status: 'ACTIVE', ...touched() } });
          await db.lotEvent.create({ data: { ...created(), lotId: dl.lotId, date: fromLocal(today), type: 'ADJUSTMENT', quantity: dl.quantity, detail: `Annulation ${orderCode}`, batchId: null } });
        }
      }
    }
    // Œufs : incrément du disponible des collectes + suppression des mouvements liés à la commande.
    const eggMoves = await db.eggMovement.findMany({ where: { farmId, refId: orderId } });
    for (const m of eggMoves) {
      await db.eggCollection.updateMany({ where: { id: m.collectionId, farmId }, data: { available: { increment: m.quantity }, ...touched() } });
    }
    if (eggMoves.length) await db.eggMovement.deleteMany({ where: { farmId, refId: orderId } });
  }

  /** Vente rapide : commande livrée et payée en une fois (sortie conditionnelle du lot ou du stock d'œufs). */
  async quickSale(i: QuickSaleInput): Promise<OrderDto> {
    await this.meta.load();
    const today = await this.time.today();
    return this.prisma.tx(async (db) => {
      const farmId = Context.farmId();
      await this.breeding.breed(db, i.breedId);
      await this.requireMethod(db, i.methodId);
      if (i.ageBracketId) await this.requireBracket(i.ageBracketId);
      let customerId = i.customerId;
      if (customerId) await this.findCustomer(db, customerId);
      else {
        const anon = (await db.customer.findFirst({ where: { farmId, name: WALK_IN_CUSTOMER, anonymized: false }, orderBy: { createdAt: 'asc' } }))
          ?? (await db.customer.create({ data: { ...created(), name: WALK_IN_CUSTOMER } }));
        customerId = anon.id;
      }
      const code = await this.nextCode(db, today);
      const o = await db.order.create({ data: { ...created(), code, customerId, status: 'DELIVERED', wantedOn: fromLocal(i.date), notes: null, quickSale: true } });
      const line = await db.orderLine.create({
        data: { farmId, orderId: o.id, breedId: i.breedId, product: i.product, ageBracketId: i.ageBracketId, sex: 'MIXED', quantity: i.quantity, unitPriceMinor: i.unitPriceMinor, reservedKind: null, reservedRef: null },
      });
      const lotId = await this.deliverLine(db, line, i.quantity, i.date as LocalDate, i.lotId ?? null);
      await this.createDelivery(db, o.id, i.date, [{ orderLineId: line.id, quantity: i.quantity, lotId }]);
      const amount = i.quantity * i.unitPriceMinor;
      // Un don (prix 0) n'a pas de paiement : les paiements sont strictement positifs.
      if (amount > 0) await db.payment.create({ data: { ...created(), customerId, orderId: o.id, date: fromLocal(i.date), amountMinor: amount, methodId: i.methodId, reference: null } });
      await this.audit.log(db, { entityType: 'Order', entityId: o.id, summary: `a vendu ${i.quantity} ${i.product === 'BIRD' ? 'sujets' : 'œufs'} (${await this.identity.formatMoney(amount, db)})`, route: `/ventes/commandes/${o.id}` });
      return this.orderDto(db, o.id, today);
    });
  }

  // ---------------- Outils ----------------

  /** Sort les sujets (lot réservé, choisi ou premier lot assez fourni de cet âge) ou les œufs (FIFO) d'une ligne ; renvoie le lot. */
  private async deliverLine(db: Db, line: { orderId: string; breedId: string; product: ProductKind; ageBracketId: string | null; reservedKind: string | null; reservedRef: string | null }, quantity: number, date: LocalDate, lotId: string | null): Promise<string | null> {
    if (line.product === 'BIRD') {
      const lot = lotId ?? (line.reservedKind === 'LOT' && line.reservedRef ? line.reservedRef : await this.flock.pickLot(line.breedId, line.ageBracketId, quantity, date));
      if (!lot) conflict('INSUFFICIENT_AVAILABLE', 'Aucun lot n’a assez de sujets de cet âge');
      await this.assertNoWithdrawal(db, lot, date);
      await this.flock.deliverFromLot(db, lot, quantity, line.orderId, date);
      return lot;
    }
    await this.eggs.takeEggs(db, line.breedId, line.product, quantity, line.orderId, date);
    return null;
  }

  /** R-S-6 : un lot traité avec un produit à délai d'attente ne se vend pas avant la fin de ce délai. */
  private async assertNoWithdrawal(db: Db, lotId: string, date: LocalDate): Promise<void> {
    const w = (await this.health.withdrawalUntil([lotId], date, db)).get(lotId);
    if (w) conflict('VALIDATION_FAILED', `Lot traité (${w.productName}) : délai d’attente jusqu’au ${w.until} exclu, vente impossible avant`);
  }

  private async createDelivery(db: Db, orderId: string, date: string, lines: Array<{ orderLineId: string; quantity: number; lotId: string | null }>): Promise<void> {
    const d = await db.delivery.create({ data: { ...created(), orderId, date: fromLocal(date) } });
    await db.deliveryLine.createMany({ data: lines.map((l) => ({ farmId: Context.farmId(), deliveryId: d.id, orderLineId: l.orderLineId, quantity: l.quantity, lotId: l.lotId })) });
  }

  /** Verrou de la commande pendant une livraison ou une annulation (pas de double livraison concurrente). */
  private async lockOrder(db: Db, id: string): Promise<void> {
    await db.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid AND farm_id = ${Context.farmId()}::uuid FOR UPDATE`;
  }

  /** Numéro lisible `CMD-<année>-<nnn>` (compteur atomique de l'élevage). */
  private async nextCode(db: Db, today: LocalDate): Promise<string> {
    const n = await this.seq.next(db, 'order');
    return `CMD-${today.slice(0, 4)}-${String(n).padStart(4, '0')}`;
  }

  private async resolveCustomer(db: Db, i: { customerId?: string; newCustomer?: { name: string; phone?: string; channelId?: string } }): Promise<string> {
    if (i.customerId) return (await this.findCustomer(db, i.customerId)).id;
    const nc = i.newCustomer!;
    const phone = nc.phone ? await this.phone(db, nc.phone) : null;
    const existing = phone ? await db.customer.findFirst({ where: { farmId: Context.farmId(), phone } }) : null;
    if (existing) return existing.id;
    if (nc.channelId) await this.requireChannel(db, nc.channelId);
    const c = await db.customer.create({ data: { ...created(), name: nc.name, phone, channelId: nc.channelId ?? null } });
    await this.audit.log(db, { entityType: 'Customer', entityId: c.id, summary: `a ajouté le client ${c.name}`, route: `/clients/${c.id}` });
    return c.id;
  }

  private async phone(db: Db, raw: string): Promise<string> {
    const p = await this.identity.normalizePhone(raw, db);
    if (!p) unprocessable('VALIDATION_FAILED', 'Numéro de téléphone invalide');
    return p;
  }

  private async requireChannel(db: Db, id: string): Promise<void> {
    if (!(await this.identity.channelLabels(db)).has(id)) notFound('Canal');
  }

  private async requireMethod(db: Db, id: string): Promise<void> {
    if (!(await this.identity.paymentMethods(db)).some((m) => m.id === id)) notFound('Moyen de paiement');
  }

  private async requireBracket(id: string): Promise<void> {
    if (!(await this.flock.brackets()).some((b) => b.id === id)) notFound('Tranche d’âge');
  }

  private async findCustomer(db: Db | PrismaService, id: string) {
    return (await db.customer.findFirst({ where: { id, farmId: Context.farmId() } })) ?? notFound('Client');
  }

  private async findOrder(db: Db | PrismaService, id: string): Promise<OrderFull> {
    return (await db.order.findFirst({ where: { id, farmId: Context.farmId() }, include: ORDER_INCLUDE })) ?? notFound('Commande');
  }

  private async orderDto(db: Db | PrismaService, id: string, today?: LocalDate): Promise<OrderDto> {
    const o = await this.findOrder(db, id);
    return (await this.view.orders(db, [o], today ?? (await this.time.today())))[0]!;
  }
}
