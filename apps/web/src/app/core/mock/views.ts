import type {
  ActorRef, Breed, BreederPool, Customer, EggCollection, EggLot, Expense, Farm, HealthEpisode,
  Housing, IncubationBatch, Incubator, Member, Meta, Order, PriceItemDto, RearingLot, StockItem, SubscriptionView, Vaccination,
} from '@guettgui/contracts';
import {
  addDays, aggregateRates, batchCalendar, bracketFor, diffDays, eggAge, eggFreshness, expectedChicks,
  incubationDay, rate, ratioCheck, subscriptionStatus, turningSlots, needsTurning, type LocalDate,
} from '@guettgui/domain';
import type { Audit, Db, DbBatch, DbCollection, DbRearingLot, DbBreederPool } from './db';
import { currencyInfo, STARTER_FARM_EXTRA } from './reference';

export { currencyInfo };

/** Côté API : réglages de la plateforme. */
const DEMO_SUBSCRIPTION = { graceDays: 7, reminderDays: 7 };

export class Views {
  constructor(private readonly db: Db, private readonly today: () => LocalDate) {}

  actor(id: string | null | undefined): ActorRef {
    const u = this.db.users.find((x) => x.id === id);
    if (!u) return { id: id ?? 'system', name: id ? 'Ancien membre' : 'Système' };
    return { id: u.id, name: u.fullName.split(' ')[0] ?? u.fullName };
  }

  meta(r: Audit): Meta {
    return { createdAt: r.createdAt, createdBy: this.actor(r.createdBy), updatedAt: r.updatedAt, updatedBy: this.actor(r.updatedBy), version: r.version };
  }

  farm(): Farm {
    const f = this.db.farm;
    const hasMoney = this.db.payments.length + this.db.expenses.length > 0;
    return { id: f.id, name: f.name, countryCode: f.countryCode, currency: currencyInfo(f.currencyCode), locale: f.locale, timezone: f.timezone, defaultLanguage: f.defaultLanguage, currencyLocked: hasMoney, settings: this.settings(), meta: this.meta(f) };
  }

  subscription(): SubscriptionView {
    const s = this.db.subscription ?? { kind: 'FREE', endsOn: null, suspended: false, seats: null };
    const status = subscriptionStatus(s, this.today(), DEMO_SUBSCRIPTION);
    return { ...status, kind: s.kind, endsOn: s.endsOn, seats: s.seats, seatsUsed: this.db.memberships.filter((m) => m.status === 'ACTIVE').length };
  }

  member(m: Db['memberships'][number]): Member {
    const u = this.db.users.find((x) => x.id === m.userId);
    return { id: m.id, userId: m.userId, fullName: u?.fullName ?? '—', phone: u?.phone ?? null, email: u?.email ?? null, role: m.role, status: m.status, lastSeenAt: m.lastSeenAt, meta: this.meta(m) };
  }

  breed(b: Db['breeds'][number]): Breed {
    return { id: b.id, name: b.name, shortCode: b.shortCode, params: { ...b.params }, notes: b.notes, active: b.active, meta: this.meta(b) };
  }

  // ---------- Reproducteurs ----------
  breederPool(p: DbBreederPool): BreederPool {
    const s = this.db.farm.settings;
    const r = ratioCheck(p.maleCount, p.femaleCount, s.femalesPerMaleTarget);
    const ratioStatus = r.femalesPerMale === null ? null
      : r.femalesPerMale < s.femalesPerMaleTarget ? 'TOO_MANY_MALES'
      : r.femalesPerMale > s.femalesPerMaleMax ? 'TOO_FEW_MALES'
      : 'OK';
    const events = this.db.breederPoolEvents.filter((e) => e.poolId === p.id);
    return {
      id: p.id, breedId: p.breedId, males: p.maleCount, females: p.femaleCount,
      total: p.maleCount + p.femaleCount, femalesPerMale: r.femalesPerMale, noMale: r.noMale,
      ratioStatus,
      status: p.status,
      events: events.map((e) => ({ id: e.id, date: e.date, type: e.type, sex: e.sex, hatchedOn: e.hatchedOn ?? null, quantity: e.quantity, subGroup: e.subGroup, reason: e.reason, by: this.actor(e.createdBy), at: e.createdAt })),
      meta: this.meta(p),
    };
  }

  // ---------- Œufs ----------
  usable(c: DbCollection): number {
    return c.collected - c.damaged;
  }

  available(c: DbCollection): number {
    return this.usable(c) - this.db.eggMovements.filter((m) => m.collectionId === c.id).reduce((a, m) => a + m.quantity, 0);
  }

  collection(c: DbCollection): EggCollection {
    const breed = this.db.breeds.find((b) => b.id === c.breedId);
    const lot = this.db.eggLots.find((x) => x.id === c.lotId);
    const age = eggAge(c.date, this.today());
    return {
      id: c.id, date: c.date, poolId: c.poolId, poolCode: breed?.name ?? '?', breedId: c.breedId, collected: c.collected, damaged: c.damaged,
      usable: this.usable(c), available: this.available(c), fertility: c.fertility, lotId: c.lotId, lotCode: lot?.code ?? '—',
      ageDays: age, freshness: eggFreshness(age, this.db.farm.settings), meta: this.meta(c),
    };
  }

  eggLot(l: Db['eggLots'][number]): EggLot {
    const cs = this.db.collections.filter((c) => c.lotId === l.id);
    const avail = cs.reduce((a, c) => a + this.available(c), 0);
    const today = this.today();
    const s = this.db.farm.settings;
    const hatchable = cs
      .filter((c) => c.fertility === 'FERTILE_EXPECTED' && eggAge(c.date, today) <= s.hatchingMaxAgeDays)
      .reduce((a, c) => a + this.available(c), 0);
    return {
      id: l.id, code: l.code, breedId: l.breedId, startDate: l.startDate, endDate: l.endDate, lotDays: l.lotDays,
      status: avail === 0 && l.endDate < today ? 'DEPLETED' : l.endDate >= today ? 'OPEN' : 'CLOSED',
      collected: cs.reduce((a, c) => a + c.collected, 0), usable: cs.reduce((a, c) => a + this.usable(c), 0),
      available: avail, hatchable, meta: this.meta(l),
    };
  }

  inStock(): DbCollection[] {
    const max = this.db.farm.settings.tableEggMaxAgeDays;
    return this.db.collections.filter((c) => this.available(c) > 0 && eggAge(c.date, this.today()) <= max);
  }

  // ---------- Couvoir ----------
  batchCounts(b: DbBatch) {
    const loaded = this.db.batchSources.filter((s) => s.batchId === b.id).reduce((a, s) => a + s.quantity, 0);
    const removed = this.db.removals.filter((r) => r.batchId === b.id).reduce((a, r) => a + r.quantity, 0);
    const hatches = this.db.hatches.filter((h) => h.batchId === b.id);
    const hatched = hatches.reduce((a, h) => a + h.alive + h.weak + h.deadAtHatch, 0);
    const alive = hatches.reduce((a, h) => a + h.alive + h.weak, 0);
    const transferred = this.db.lotEvents.filter((e) => e.batchId === b.id && e.type === 'TRANSFER_IN').reduce((a, e) => a + e.quantity, 0);
    return { loaded, removed, hatched, alive, transferred, present: loaded - removed - hatched, ready: alive - transferred };
  }

  /** Taux historiques par race (fécondité, éclosion) sur les chargements mirés. */
  breedRates(breedId: string, from?: string, to?: string) {
    const fert = [];
    const hatch = [];
    for (const b of this.db.batches.filter((x) => x.breedId === breedId && (!from || x.loadedOn >= from) && (!to || x.loadedOn <= to))) {
      const cs = this.db.candlings.filter((c) => c.batchId === b.id);
      if (cs.length === 0) continue;
      const examined = cs.reduce((a, c) => a + c.examined, 0);
      const fertile = cs.reduce((a, c) => a + c.fertile, 0);
      fert.push(rate(fertile, examined));
      if (b.status === 'CLOSED') {
        const k = this.batchCounts(b);
        hatch.push(rate(k.hatched, fertile));
      }
    }
    return { fertility: aggregateRates(fert), hatch: aggregateRates(hatch) };
  }

  batch(b: DbBatch): IncubationBatch {
    const k = this.batchCounts(b);
    const inc = this.db.incubators.find((i) => i.id === b.incubatorId);
    const cal = batchCalendar(b.loadedOn, b.params);
    const candlings = this.db.candlings.filter((c) => c.batchId === b.id);
    const examined = candlings.reduce((a, c) => a + c.examined, 0);
    const fertile = candlings.reduce((a, c) => a + c.fertile, 0);
    const rates = this.breedRates(b.breedId);
    const f = rates.fertility.value ?? this.settings().defaultFertilityPercent / 100;
    const h = rates.hatch.value ?? this.settings().defaultHatchPercent / 100;
    const open = b.status !== 'CLOSED' && b.status !== 'CANCELLED';
    const hasHatch = k.hatched > 0;
    return {
      id: b.id, number: b.number, code: `C${(inc?.name ?? '').replace(/\D/g, '') || '0'}-${String(b.number).padStart(3, '0')}`,
      incubatorId: b.incubatorId, incubatorName: inc?.name ?? '—', breedId: b.breedId, status: b.status,
      calendar: { loadedOn: cal.loadedOn, candlingOn: cal.candlingOn, hatchStartOn: cal.hatchStartOn, transferOn: cal.transferOn, closeOn: cal.closeOn },
      day: incubationDay(b.loadedOn, b.closedOn ?? this.today()),
      loaded: k.loaded, removed: k.removed, hatched: k.hatched, transferred: k.transferred, present: k.present, readyToTransfer: k.ready,
      sources: this.db.batchSources.filter((s) => s.batchId === b.id).map((s) => {
        const c = this.db.collections.find((x) => x.id === s.collectionId);
        return { collectionId: s.collectionId, collectionDate: c?.date ?? '', lotCode: this.db.eggLots.find((l) => l.id === c?.lotId)?.code ?? '—', quantity: s.quantity, ageDays: s.ageDays };
      }),
      candlings: candlings.map((c) => ({ id: c.id, date: c.date, examined: c.examined, fertile: c.fertile, clear: c.clear, dead: c.dead, doubtful: c.doubtful, by: this.actor(c.createdBy) })),
      removals: this.db.removals.filter((r) => r.batchId === b.id && !r.atClose).map((r) => ({ id: r.id, date: r.date, day: r.day, quantity: r.quantity, reason: r.reason, by: this.actor(r.createdBy) })),
      hatches: this.db.hatches.filter((x) => x.batchId === b.id).map((x) => ({ id: x.id, date: x.date, alive: x.alive, weak: x.weak, deadAtHatch: x.deadAtHatch, by: this.actor(x.createdBy) })),
      expectedChicks: open && !hasHatch ? { kind: 'forecast', value: expectedChicks(k.present, f, h, candlings.length > 0), reliability: rates.fertility.denominator >= 100 ? 'HISTORY' : rates.fertility.denominator >= 20 ? 'WEAK_HISTORY' : 'DEFAULT_ASSUMPTION' } : null,
      reservedChicks: this.batchReserved(b.id),
      fertility: rate(fertile, examined),
      hatchRate: rate(k.hatched, fertile),
      closedOn: b.closedOn,
      closeBreakdown: this.db.removals.filter((r) => r.batchId === b.id && r.atClose).map((r) => ({ reason: r.reason, quantity: r.quantity })),
      meta: this.meta(b),
    };
  }

  incubator(i: Db['incubators'][number]): Incubator {
    const today = this.today();
    const open = this.db.batches.filter((b) => b.incubatorId === i.id && b.status !== 'CLOSED' && b.status !== 'CANCELLED');
    const segs = open.map((b) => {
      const k = this.batchCounts(b);
      return { batchId: b.id, breedId: b.breedId, eggs: k.loaded - k.removed - k.transferred };
    });
    const occupied = segs.reduce((a, s) => a + s.eggs, 0);
    const events = open.flatMap((b) => {
      const cal = batchCalendar(b.loadedOn, b.params);
      const k = this.batchCounts(b);
      const candled = this.db.candlings.some((c) => c.batchId === b.id);
      const list: Array<{ kind: 'CANDLING' | 'HATCH' | 'TRANSFER' | 'CLOSE'; date: string }> = [];
      if (!candled) list.push({ kind: 'CANDLING', date: cal.candlingOn });
      else if (k.hatched === 0) list.push({ kind: 'HATCH', date: cal.hatchStartOn });
      else if (k.ready > 0) list.push({ kind: 'TRANSFER', date: cal.transferOn });
      else list.push({ kind: 'CLOSE', date: cal.closeOn });
      return list.map((e) => ({ ...e, batchId: b.id, batchNumber: b.number }));
    }).sort((a, b) => (a.date < b.date ? -1 : 1));
    const next = events[0];
    const needs = i.type === 'MANUAL' && open.some((b) => needsTurning(incubationDay(b.loadedOn, today), b.params));
    const slots = needs ? turningSlots(i.turnsPerDay) : [];
    return {
      id: i.id, name: i.name, type: i.type, capacity: i.capacity, turnsPerDay: i.turnsPerDay, status: i.status, occupied, free: Math.max(0, i.capacity - occupied), segments: segs,
      nextEvent: next ? { ...next, isToday: next.date === today, isLate: next.date < today } : null,
      turningToday: slots.map((time) => {
        const t = this.db.turnings.find((x) => x.incubatorId === i.id && x.date === today && x.time === time);
        return { time, done: !!t, doneBy: t ? this.actor(t.createdBy) : null, doneAt: t?.createdAt ?? null };
      }),
      meta: this.meta(i),
    };
  }

  // ---------- Lots d'élevage ----------
  lotCounts(lot: DbRearingLot) {
    const ev = this.db.lotEvents.filter((e) => e.lotId === lot.id);
    const sumOf = (types: string[]) => ev.filter((e) => types.includes(e.type)).reduce((a, e) => a + e.quantity, 0);
    const initial = sumOf(['TRANSFER_IN', 'SPLIT_IN']);
    const deaths = sumOf(['DEATH']);
    const sold = sumOf(['SALE']);
    const out = sumOf(['CULL', 'SPLIT_OUT', 'PROMOTION']);
    const adj = sumOf(['ADJUSTMENT']);
    return { initial, deaths, sold, current: initial - deaths - sold - out + adj };
  }

  lotReserved(lotId: string): number {
    return this.db.orderLines
      .filter((l) => l.reservedKind === 'LOT' && l.reservedRef === lotId)
      .filter((l) => { const o = this.db.orders.find((x) => x.id === l.orderId); return o && o.status !== 'CANCELLED' && o.status !== 'DELIVERED'; })
      .reduce((a, l) => a + l.quantity - this.deliveredOfLine(l.id), 0);
  }

  batchReserved(batchId: string): number {
    const b = this.db.batches.find((x) => x.id === batchId);
    const transferOn = b ? addDays(b.loadedOn, b.params.hatchStartDay + Math.ceil(b.params.restHours / 24)) : null;
    return this.db.orderLines
      .filter((l) => {
        // Explicitly reserved on this batch
        if (l.reservedKind === 'BATCH' && l.reservedRef === batchId) return true;
        // Fallback: BIRD order for same breed whose wantedOn matches the batch transfer date
        if (transferOn && l.product === 'BIRD' && b && l.breedId === b.breedId && l.reservedKind !== 'LOT') {
          const o = this.db.orders.find((x) => x.id === l.orderId);
          if (o && o.wantedOn === transferOn) return true;
        }
        return false;
      })
      .filter((l) => { const o = this.db.orders.find((x) => x.id === l.orderId); return o && o.status !== 'CANCELLED' && o.status !== 'DELIVERED'; })
      .reduce((a, l) => a + l.quantity - this.deliveredOfLine(l.id), 0);
  }

  deliveredOfLine(lineId: string): number {
    return this.db.deliveries.flatMap((d) => d.lines).filter((x) => x.lineId === lineId).reduce((a, x) => a + x.quantity, 0);
  }

  /** Paramètres de l'élevage complétés par les valeurs de départ (données de démo plus anciennes). */
  settings() {
    return { ...STARTER_FARM_EXTRA, ...this.db.farm.settings };
  }

  rearingLot(lot: DbRearingLot): RearingLot {
    const k = this.lotCounts(lot);
    const age = diffDays(this.today(), lot.hatchedOn);
    const b = bracketFor(this.db.brackets, lot.hatchedOn, this.today());
    const housing = this.db.housings.find((h) => h.id === lot.housingId);
    const transfers = this.db.lotEvents.filter((e) => e.lotId === lot.id && e.type === 'TRANSFER_IN' && e.batchId);
    // R-S-5 : décès du jour au-delà d'un % (paramètre) de l'effectif du matin.
    const deathsToday = this.db.lotEvents.filter((e) => e.lotId === lot.id && e.type === 'DEATH' && e.date === this.today()).reduce((a, e) => a + e.quantity, 0);
    const morning = k.current + deathsToday;
    const st = this.settings();
    const ongoing = this.db.episodes.some((e) => e.targetKind === 'LOT' && e.targetRef === lot.id && !e.endedOn);
    return {
      id: lot.id, code: lot.code, breedId: lot.breedId, hatchedOn: lot.hatchedOn, ageDays: age, bracketLabel: b?.label ?? null,
      initial: k.initial, current: k.current, deaths: k.deaths, sold: k.sold, reserved: this.lotReserved(lot.id),
      housingId: lot.housingId, housingName: housing?.name ?? null, housingKind: housing?.kind ?? null, sex: lot.sex, goal: lot.goal, status: lot.status,
      mixedOrigins: new Set(transfers.map((e) => e.batchId)).size > 1,
      origins: transfers.map((e) => ({ batchId: e.batchId!, batchCode: `n° ${this.db.batches.find((x) => x.id === e.batchId)?.number ?? '?'}`, quantity: e.quantity })),
      events: this.db.lotEvents.filter((e) => e.lotId === lot.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map((e) => ({ id: e.id, date: e.date, type: e.type, quantity: e.quantity, detail: e.detail, by: this.actor(e.createdBy), at: e.createdAt })),
      mortality: age < st.mortalityMinAgeDays ? { value: null, numerator: k.deaths, denominator: k.initial, reason: 'TOO_FEW' } : rate(k.deaths, k.initial),
      healthAlert: ongoing || (morning > 0 && (deathsToday * 100) / morning > st.dailyMortalityAlertPercent),
      meta: this.meta(lot),
    };
  }

  housing(h: Db['housings'][number]): Housing {
    const occupied = this.db.rearingLots.filter((l) => l.housingId === h.id && l.status === 'ACTIVE').reduce((a, l) => a + this.lotCounts(l).current, 0);
    return { id: h.id, name: h.name, kind: h.kind, capacity: h.capacity, occupied, free: Math.max(0, h.capacity - occupied), inMaintenance: h.inMaintenance ?? false, meta: this.meta(h) };
  }

  // ---------- Ventes ----------
  order(o: Db['orders'][number]): Order {
    const c = this.db.customers.find((x) => x.id === o.customerId);
    const lines = this.db.orderLines.filter((l) => l.orderId === o.id);
    const payments = this.db.payments.filter((p) => p.orderId === o.id);
    const total = lines.reduce((a, l) => a + l.quantity * l.unitPriceMinor, 0);
    const delivered = lines.reduce((a, l) => a + this.deliveredOfLine(l.id) * l.unitPriceMinor, 0);
    const paid = payments.filter((p) => !p.cancelledAt).reduce((a, p) => a + p.amountMinor, 0);
    const label = (l: (typeof lines)[number]) => {
      const breed = this.db.breeds.find((b) => b.id === l.breedId)?.name ?? '';
      if (l.product === 'TABLE_EGG') return `Œufs à manger ${breed}`;
      if (l.product === 'HATCHING_EGG') return `Œufs à couver ${breed}`;
      const br = this.db.brackets.find((b) => b.id === l.ageBracketId)?.label ?? '';
      return `${breed} ${br}`.trim();
    };
    const open = !['DELIVERED', 'CANCELLED'].includes(o.status);
    return {
      id: o.id, code: o.code, customerId: o.customerId, customerName: c?.name ?? '—', customerPhone: c?.phone ?? null, status: o.status, wantedOn: o.wantedOn,
      lines: lines.map((l) => ({ id: l.id, breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, label: label(l), sex: l.sex, quantity: l.quantity, delivered: this.deliveredOfLine(l.id), unitPriceMinor: l.unitPriceMinor, wantedOn: o.wantedOn, reservedOn: l.reservedKind ? { kind: l.reservedKind, ref: l.reservedRef } : null })),
      payments: payments.map((p) => ({ id: p.id, date: p.date, amountMinor: p.amountMinor, methodId: p.methodId, methodLabel: this.db.paymentMethods.find((m) => m.id === p.methodId)?.label ?? '—', reference: p.reference, receivedBy: this.actor(p.createdBy), cancelledAt: p.cancelledAt })),
      deliveries: this.db.deliveries.filter((d) => d.orderId === o.id).map((d) => ({ id: d.id, date: d.date, lines: d.lines.map((x) => ({ lineId: x.lineId, quantity: x.quantity })), deliveredBy: this.actor(d.createdBy) })),
      totalMinor: total, paidMinor: paid, deliveredMinor: delivered, restMinor: Math.max(0, total - paid),
      takenBy: this.actor(o.createdBy), isLate: open && o.wantedOn < this.today(), quickSale: o.quickSale, meta: this.meta(o),
    };
  }

  customer(c: Db['customers'][number]): Customer {
    const orders = this.db.orders.filter((o) => o.customerId === c.id && o.status !== 'CANCELLED');
    const delivered = orders.reduce((a, o) => a + this.order(o).deliveredMinor, 0);
    const paid = this.db.payments.filter((p) => p.customerId === c.id && !p.cancelledAt).reduce((a, p) => a + p.amountMinor, 0);
    const ch = this.db.channels.find((x) => x.id === c.channelId);
    return { id: c.id, name: c.name, phone: c.phone, zone: c.zone, channelId: c.channelId, channelLabel: ch?.label ?? null, notes: c.notes, balanceMinor: delivered - paid, ordersCount: orders.length, meta: this.meta(c) };
  }

  price(p: Db['prices'][number]): PriceItemDto {
    return { id: p.id, breedId: p.breedId, product: p.product, ageBracketId: p.ageBracketId, sex: p.sex, unitPriceMinor: p.unitPriceMinor, validFrom: p.validFrom, validTo: p.validTo, meta: this.meta(p) };
  }

  /** Œufs à couver prévus à une date (ponte moyenne × jours) — prévision. */
  layingPerDay(breedId: string): number {
    const since = addDays(this.today(), -14);
    const cs = this.db.collections.filter((c) => c.breedId === breedId && c.date >= since && c.date < this.today() && c.fertility === 'FERTILE_EXPECTED');
    return cs.reduce((a, c) => a + this.usable(c), 0) / 14;
  }

  // ---------- Argent ----------
  expense(e: Db['expenses'][number]): Expense {
    return { id: e.id, date: e.date, category: e.category as Expense['category'], amountMinor: e.amountMinor, description: e.description, supplierName: e.supplierName, paidBy: e.paidBy ? this.actor(e.paidBy) : null, status: e.status, recurringId: e.recurringId, allocation: { kind: e.allocationKind, ref: e.allocationRef }, funding: e.funding ?? null, addToStock: !!e.stockItemId, meta: this.meta(e) };
  }

  stockItem(s: Db['stockItems'][number]): StockItem {
    const units = this.db.stockUnits.filter((u) => u.itemId === s.id).sort((a, b) => (a.addedOn < b.addedOn ? -1 : 1));
    const isContinuous = (['KG', 'G', 'L', 'ML'] as string[]).includes(s.unit);
    const toUnitDto = (u: Db['stockUnits'][number]): import('@guettgui/contracts').StockUnit => {
      const status = u.closedOn ? 'CLOSED' : u.startedOn ? 'OPEN' : 'PENDING';
      const durationDays = u.startedOn && u.closedOn ? Math.max(1, Math.round((new Date(u.closedOn).getTime() - new Date(u.startedOn).getTime()) / 86400000)) : null;
      const consumed = u.qty !== null && u.remainingQty !== null ? u.qty - u.remainingQty : null;
      return { id: u.id, status, addedOn: u.addedOn, startedOn: u.startedOn, closedOn: u.closedOn, qty: u.qty, remainingQty: u.remainingQty, consumed, durationDays, by: this.actor(u.createdBy) };
    };
    const openUnit = units.find((u) => u.startedOn && !u.closedOn) ?? null;
    const openQty = isContinuous && openUnit ? (openUnit.qty ?? 0) : null;
    return {
      id: s.id, name: s.name, kind: s.kind, unit: s.unit,
      pendingCount: units.filter((u) => !u.startedOn && !u.closedOn).length,
      openCount: openUnit ? 1 : 0,
      openQty,
      units: units.slice().reverse().map(toUnitDto),
      meta: this.meta(s),
    };
  }

  episode(e: Db['episodes'][number]): HealthEpisode {
    const lot = e.targetKind === 'LOT' ? this.db.rearingLots.find((l) => l.id === e.targetRef) : null;
    const pool = e.targetKind === 'BREEDER_POOL' ? this.db.breederPools.find((p) => p.id === e.targetRef) : null;
    const poolBreed = pool ? this.db.breeds.find((b) => b.id === pool.breedId) : null;
    const deaths = lot ? this.db.lotEvents.filter((x) => x.lotId === lot.id && x.type === 'DEATH' && x.date >= e.startedOn && (!e.endedOn || x.date <= e.endedOn)).reduce((a, x) => a + x.quantity, 0) : 0;
    const poolLabel = pool ? `Reproducteurs ${poolBreed?.name ?? ''} (${pool.maleCount}♂ ${pool.femaleCount}♀)`.trim() : '—';
    const severe = ['Mortalité brutale', 'Difficulté à respirer', 'Torticolis', 'Paralysie'].some((s) => e.symptoms.includes(s));
    return {
      id: e.id, target: { kind: e.targetKind, ref: e.targetRef, label: lot?.code ?? poolLabel }, startedOn: e.startedOn, endedOn: e.endedOn,
      status: e.endedOn ? 'CLOSED' : 'ONGOING', symptoms: e.symptoms, suspicion: e.suspicion, diagnosis: e.diagnosis, deaths, severe,
      treatments: this.db.treatments.filter((t) => t.episodeId === e.id).map((t) => ({ id: t.id, date: t.date, productName: t.productName, dose: t.dose, adviceSource: t.adviceSource, durationDays: t.durationDays, withdrawalDays: t.withdrawalDays, by: this.actor(t.createdBy) })),
      meta: this.meta(e),
    };
  }

  vaccination(v: Db['vaccinations'][number]): Vaccination {
    return { id: v.id, lotId: v.lotId, lotCode: this.db.rearingLots.find((l) => l.id === v.lotId)?.code ?? '—', vaccine: v.vaccine, dueOn: v.dueOn, doneOn: v.doneOn, doneBy: v.doneBy ? this.actor(v.doneBy) : null, meta: this.meta(v) };
  }
}
