import {
  cashContributionInput, cashMovementPage, cashOpeningInput, cashSummary, cancelOrderInput, customerInput, deliveryInput, episodeInput, expenseInput, orderInput, paymentInput, priceInput,
  quickSaleInput, recurringExpenseInput, addUnitsInput, startUnitInput, closeUnitInput, stockItemInput, treatmentInput, vaccinationDoneInput,
  type AvailabilityRow, type MoneySummary,
} from '@guettgui/contracts';
import {
  addDays, availability, birdReservations, bracketFor, diffDays, eggAvailability, isValidForIncubation, orderStatusFromDeliveries,
  placeOccupancyDays, capacityDiagnostic, proposeFifo, resolvePrice, type LocalDate, type ReservationLine,
} from '@guettgui/domain';
import { newId, type DbBatch, type DbOrder, type DbOrderLine } from './db';
import { ApiProblem, notFound, versionCheck, type Ctx, type MockServer } from './server';
import { normalizePhone } from './routes-core';

const by = <T extends { id: string }>(list: T[], id: string | undefined, what: string): T => list.find((x) => x.id === id) ?? notFound(what);

/** Éclosion d'un chargement : la première notée, sinon celle prévue. */
const birthOf = (ctx: Ctx, b: DbBatch): LocalDate =>
  ctx.db.hatches.filter((h) => h.batchId === b.id).map((h) => h.date).sort()[0] ?? addDays(b.loadedOn, b.params.hatchStartDay);

/** Disponibilités d'une semaine par race et tranche (certain + prévu − réservé). */
export function availabilityFor(ctx: Ctx, breedId: string, on: LocalDate): AvailabilityRow[] {
  const { db, v } = ctx;
  const rows: AvailabilityRow[] = [];
  const reservations: ReservationLine[] = db.orderLines
    .filter((l) => l.breedId === breedId)
    .filter((l) => { const o = db.orders.find((x) => x.id === l.orderId); return o && !['CANCELLED', 'DELIVERED'].includes(o.status); })
    .map((l) => {
      const batch = l.reservedKind === 'BATCH' ? db.batches.find((b) => b.id === l.reservedRef) : undefined;
      const lot = l.reservedKind === 'LOT' ? db.rearingLots.find((x) => x.id === l.reservedRef) : undefined;
      return { id: l.id, product: l.product, ageBracketId: l.ageBracketId, kind: l.reservedKind, hatchedOn: lot?.hatchedOn ?? (batch ? birthOf(ctx, batch) : null), remaining: l.quantity - v.deliveredOfLine(l.id) };
    });
  const taken = (lines: ReservationLine[]) => lines.reduce((a, l) => a + l.remaining, 0);
  const ids = (lines: ReservationLine[]) => lines.map((l) => l.id);
  const priceOf = (product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG', ageBracketId: string | null) =>
    resolvePrice(db.prices, { breedId, product, ageBracketId, sex: 'MIXED', on })?.unitPriceMinor ?? null;

  for (const br of db.brackets) {
    // Certain : sujets vivants des lots qui auront cet âge à la date.
    const certain = db.rearingLots.filter((l) => l.status === 'ACTIVE' && l.breedId === breedId && bracketFor(db.brackets, l.hatchedOn, on)?.id === br.id)
      .reduce((a, l) => a + v.lotCounts(l).current, 0)
      + db.batches.filter((b) => b.breedId === breedId && v.batchCounts(b).ready > 0).reduce((a, b) => a + (bracketFor(db.brackets, birthOf(ctx, b), on)?.id === br.id ? v.batchCounts(b).ready : 0), 0);
    // Prévu : éclosions à venir (chargements ouverts sans éclosion) qui auront cet âge.
    const forecast = db.batches.filter((b) => b.breedId === breedId && b.status === 'INCUBATING' && v.batchCounts(b).hatched === 0)
      .filter((b) => { const hatchOn = addDays(b.loadedOn, b.params.hatchStartDay); return hatchOn <= on && bracketFor(db.brackets, hatchOn, on)?.id === br.id; })
      .reduce((a, b) => { const bt = v.batch(b); return a + (bt.expectedChicks?.value ?? 0); }, 0);
    const held = birdReservations(reservations, db.brackets, br.id, on);
    const av = availability(certain, forecast, taken(held));
    rows.push({ breedId, product: 'BIRD', ageBracketId: br.id, label: br.label, ...av, reservedLineIds: ids(held), unitPriceMinor: priceOf('BIRD', br.id) });
  }
  const stock = v.inStock().filter((c) => c.breedId === breedId);
  const hatchable = stock.filter((c) => isValidForIncubation(c.date, on, c.fertility, db.farm.settings)).reduce((a, c) => a + v.available(c), 0);
  const days = Math.max(0, diffDays(on, ctx.today));
  const layingForecast = Math.floor(v.layingPerDay(breedId) * Math.min(days, db.farm.settings.hatchingMaxAgeDays));
  const eggLines = (product: string) => reservations.filter((l) => l.product === product && l.kind !== 'WAITLIST' && l.remaining > 0);
  const [hatchingLines, tableLines] = [eggLines('HATCHING_EGG'), eggLines('TABLE_EGG')];
  const eggs = eggAvailability({ stock: stock.reduce((a, c) => a + v.available(c), 0), hatchable, layingForecast, reservedHatching: taken(hatchingLines), reservedTable: taken(tableLines) });
  rows.push({ breedId, product: 'HATCHING_EGG', ageBracketId: null, label: 'Œufs à couver', ...eggs.hatching, reservedLineIds: ids(hatchingLines), unitPriceMinor: priceOf('HATCHING_EGG', null) });
  rows.push({ breedId, product: 'TABLE_EGG', ageBracketId: null, label: 'Œufs à manger', ...eggs.table, reservedLineIds: ids(tableLines), unitPriceMinor: priceOf('TABLE_EGG', null) });
  return rows;
}

function findCustomer(ctx: Ctx, input: { customerId?: string; newCustomer?: { name: string; phone?: string; channelId?: string } }): string {
  if (input.customerId) return by(ctx.db.customers, input.customerId, 'Client').id;
  const nc = input.newCustomer!;
  const phone = nc.phone ? normalizePhone(nc.phone, ctx.db.farm.countryCode) : null;
  const existing = phone ? ctx.db.customers.find((c) => c.phone === phone) : null;
  if (existing) return existing.id;
  const c = { id: newId(), ...ctx.stamp(), name: nc.name, phone, zone: null, channelId: nc.channelId ?? null, notes: null, anonymized: false };
  ctx.db.customers.push(c);
  ctx.log('Customer', c.id, `a ajouté le client ${c.name}`, `/clients/${c.id}`);
  return c.id;
}

/** Sort `quantity` œufs du stock (FIFO) pour une vente ; refuse si le stock ne suffit pas. */
function takeEggs(ctx: Ctx, breedId: string, product: 'HATCHING_EGG' | 'TABLE_EGG', quantity: number, refId: string, date: LocalDate) {
  const s = ctx.db.farm.settings;
  const stock = ctx.v.inStock().filter((c) => c.breedId === breedId);
  const accept = product === 'HATCHING_EGG'
    ? (c: { fertility: 'FERTILE_EXPECTED' | 'NON_FERTILE'; collectedOn: string }) => isValidForIncubation(c.collectedOn, date, c.fertility, s)
    : () => true;
  const { allocations, missing } = proposeFifo(stock.map((c) => ({ id: c.id, collectedOn: c.date, available: ctx.v.available(c), fertility: c.fertility })), quantity, date, (c) => accept(c));
  if (missing > 0) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Il manque ${missing} œufs en stock`);
  for (const a of allocations) ctx.db.eggMovements.push({ id: newId(), ...ctx.stamp(), collectionId: a.collectionId, date, type: product === 'HATCHING_EGG' ? 'SALE_HATCHING' : 'SALE_TABLE', quantity: a.quantity, refId, reason: null });
}

function deliverLine(ctx: Ctx, line: DbOrderLine, quantity: number, date: LocalDate, lotId: string | null): string | null {
  if (line.product === 'BIRD') {
    const lot = lotId ? by(ctx.db.rearingLots, lotId, 'Lot')
      : line.reservedKind === 'LOT' && line.reservedRef ? by(ctx.db.rearingLots, line.reservedRef, 'Lot')
      : ctx.db.rearingLots.find((l) => l.status === 'ACTIVE' && l.breedId === line.breedId && bracketFor(ctx.db.brackets, l.hatchedOn, date)?.id === line.ageBracketId && ctx.v.lotCounts(l).current >= quantity);
    if (!lot) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', "Aucun lot n'a assez de sujets de cet \u00e2ge");
    const k = ctx.v.lotCounts(lot);
    if (k.current < quantity) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `${lot.code} n'a que ${k.current} sujets`);
    ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, date, type: 'SALE', quantity, detail: null, batchId: null });
    if (k.current === quantity) lot.status = 'CLOSED';
    return lot.id;
  }
  takeEggs(ctx, line.breedId, line.product, quantity, line.orderId, date);
  return null;
}

function refreshStatus(ctx: Ctx, o: DbOrder) {
  const lines = ctx.db.orderLines.filter((l) => l.orderId === o.id).map((l) => ({ ordered: l.quantity, delivered: ctx.v.deliveredOfLine(l.id) }));
  o.status = orderStatusFromDeliveries(lines, o.status);
}

export function registerBiz(s: MockServer): void {
  const r = s.router;

  // ---------------- Clients ----------------
  r.get('/customers', (ctx) => {
    const q = (ctx.req.query.get('q') ?? '').toLowerCase();
    return ctx.db.customers.filter((c) => !c.anonymized && (!q || c.name.toLowerCase().includes(q) || (c.phone ?? '').includes(q))).map((c) => ctx.v.customer(c)).sort((a, b) => a.name.localeCompare(b.name));
  });
  r.get('/customers/:id', (ctx) => {
    const c = by(ctx.db.customers, ctx.params['id'], 'Client');
    return { ...ctx.v.customer(c), orders: ctx.req.query.get('includeOrders') === 'false' ? [] : ctx.db.orders.filter((o) => o.customerId === c.id).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).map((o) => ctx.v.order(o)) };
  });
  r.get('/customers/:id/orders', (ctx) => ctx.db.orders.filter((o) => o.customerId === ctx.params['id'])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).map((o) => ctx.v.order(o)));
  r.post('/customers', (ctx) => {
    const i = ctx.parse(customerInput);
    const phone = i.phone ? normalizePhone(i.phone, ctx.db.farm.countryCode) : null;
    if (phone && ctx.db.customers.some((c) => c.phone === phone)) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Un client a déjà ce numéro');
    const c = { id: newId(), ...ctx.stamp(), name: i.name, phone, zone: i.zone ?? null, channelId: i.channelId ?? null, notes: i.notes ?? null, anonymized: false };
    ctx.db.customers.push(c);
    ctx.log('Customer', c.id, `a ajouté le client ${c.name}`, `/clients/${c.id}`);
    return ctx.v.customer(c);
  });
  r.patch('/customers/:id', (ctx) => {
    const c = by(ctx.db.customers, ctx.params['id'], 'Client');
    versionCheck(ctx, c);
    const i = ctx.parse(customerInput.partial());
    Object.assign(c, { ...i, phone: i.phone ? normalizePhone(i.phone, ctx.db.farm.countryCode) : c.phone });
    ctx.touch(c);
    ctx.log('Customer', c.id, `a modifié la fiche de ${c.name}`, `/clients/${c.id}`, 'UPDATE');
    return ctx.v.customer(c);
  });
  r.post('/customers/:id/anonymize', (ctx) => {
    const c = by(ctx.db.customers, ctx.params['id'], 'Client');
    c.name = 'Client anonymisé';
    c.phone = null;
    c.zone = null;
    c.notes = null;
    c.anonymized = true;
    ctx.touch(c);
    ctx.log('Customer', c.id, 'a anonymisé un client', null, 'UPDATE');
    return { ok: true };
  }, 'admin');

  // ---------------- Prix et disponibilités ----------------
  r.get('/age-brackets', (ctx) => ctx.db.brackets);
  r.post('/age-brackets', (ctx) => {
    const i = ctx.req.body as { code: string; minDays: number; maxDays: number | null; label: string };
    if (ctx.db.brackets.some((b) => b.code === i.code)) throw new ApiProblem(409, 'DUPLICATE_BRACKET', `La tranche « ${i.label} » existe déjà.`);
    const b = { id: newId(), code: i.code, label: i.label, minDays: i.minDays, maxDays: i.maxDays };
    ctx.db.brackets.push(b);
    return b;
  });
  r.delete('/age-brackets/:id', (ctx) => {
    const idx = ctx.db.brackets.findIndex((b) => b.id === ctx.params['id']);
    if (idx === -1) notFound('Tranche d\u2019\u00e2ge');
    ctx.db.brackets.splice(idx, 1);
  });
  r.get('/prices', (ctx) => ctx.db.prices.filter((p) => p.validTo === null || p.validTo >= ctx.today).map((p) => ctx.v.price(p)));
  r.post('/prices', (ctx) => {
    const i = ctx.parse(priceInput);
    // R-V-1 : le nouveau prix ferme l'ancien la veille ; les commandes gardent leur prix.
    for (const p of ctx.db.prices.filter((x) => x.breedId === i.breedId && x.product === i.product && x.ageBracketId === i.ageBracketId && x.sex === i.sex && x.validTo === null)) {
      p.validTo = addDays(i.validFrom, -1);
      ctx.touch(p);
    }
    const p = { id: newId(), ...ctx.stamp(), ...i, validTo: null };
    ctx.db.prices.push(p);
    ctx.log('PriceItem', p.id, 'a changé un prix', '/ventes/prix', 'UPDATE');
    return ctx.v.price(p);
  }, 'admin');
  r.delete('/prices/:id', (ctx) => {
    const idx = ctx.db.prices.findIndex((p) => p.id === ctx.params['id']);
    if (idx === -1) notFound('Prix');
    ctx.db.prices.splice(idx, 1);
  }, 'admin');
  r.get('/availability', (ctx) => {
    const breedId = ctx.req.query.get('breedId') ?? ctx.db.breeds[0]?.id ?? '';
    const on = (ctx.req.query.get('date') ?? ctx.today) as LocalDate;
    return availabilityFor(ctx, breedId, on);
  });
  r.get('/price', (ctx) => {
    const q = ctx.req.query;
    const p = resolvePrice(ctx.db.prices, { breedId: q.get('breedId') ?? '', product: (q.get('product') ?? 'BIRD') as 'BIRD', ageBracketId: q.get('ageBracketId') || null, sex: 'MIXED', on: (q.get('date') ?? ctx.today) as LocalDate });
    return { unitPriceMinor: p?.unitPriceMinor ?? null };
  });

  // ---------------- Commandes ----------------
  r.get('/orders', (ctx) => {
    const st = ctx.req.query.get('status');
    const groups: Record<string, string[]> = { open: ['DRAFT', 'RESERVED', 'CONFIRMED', 'PARTIALLY_DELIVERED'], done: ['DELIVERED'], cancelled: ['CANCELLED'] };
    return ctx.db.orders.filter((o) => !st || (groups[st] ?? [st]).includes(o.status)).map((o) => ctx.v.order(o)).sort((a, b) => (a.wantedOn < b.wantedOn ? -1 : 1));
  });
  r.get('/orders/:id', (ctx) => ctx.v.order(by(ctx.db.orders, ctx.params['id'], 'Commande')));
  r.post('/orders', (ctx) => {
    const i = ctx.parse(orderInput);
    const customerId = findCustomer(ctx, i);
    const year = ctx.today.slice(0, 4);
    const o: DbOrder = { id: newId(), ...ctx.stamp(), code: `CMD-${year}-${String(ctx.seq('order')).padStart(4, '0')}`, customerId, status: 'RESERVED', wantedOn: i.wantedOn, notes: i.notes ?? null, quickSale: false, cancelReason: null };
    ctx.db.orders.push(o);
    for (const l of i.lines) {
      const price = l.unitPriceMinor ?? resolvePrice(ctx.db.prices, { breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, sex: l.sex, on: i.wantedOn })?.unitPriceMinor;
      if (price === undefined || price === null) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Aucun prix défini pour cet article');
      const rows = availabilityFor(ctx, l.breedId, i.wantedOn);
      const row = rows.find((x) => x.product === l.product && x.ageBracketId === l.ageBracketId);
      // Un œuf bon à couver peut toujours être mangé (R-V-11).
      const hatching = rows.find((x) => x.product === 'HATCHING_EGG');
      const spare = l.product === 'TABLE_EGG' && hatching ? Math.max(0, hatching.available - hatching.forecast) : 0;
      const enough = (row?.available ?? 0) + spare >= l.quantity;
      // Réservation sur la source la plus sûre : lot existant, sinon chargement, sinon liste d'attente.
      let reservedKind: DbOrderLine['reservedKind'] = enough ? 'EGGS' : 'WAITLIST';
      let reservedRef: string | null = null;
      if (l.product === 'BIRD' && enough) {
        // Si la date souhaitée correspond au jour de sortie d'un chargement, réserver sur ce chargement
        // (l'utilisateur commande des poussins à venir, pas des sujets déjà en élevage).
        const candidates = ctx.db.batches.filter((b) => { const k = ctx.v.batchCounts(b); return b.breedId === l.breedId && (k.ready > 0 || (b.status === 'INCUBATING' && k.hatched === 0)) && bracketFor(ctx.db.brackets, birthOf(ctx, b), i.wantedOn)?.id === l.ageBracketId; });
        const batchOnDate = candidates.find((b) => b.status === 'INCUBATING'
          && addDays(b.loadedOn, b.params.hatchStartDay + Math.ceil(b.params.restHours / 24)) === i.wantedOn);
        if (batchOnDate) {
          reservedKind = 'BATCH';
          reservedRef = batchOnDate.id;
        } else {
          const lot = ctx.db.rearingLots.find((x) => x.status === 'ACTIVE' && x.breedId === l.breedId && bracketFor(ctx.db.brackets, x.hatchedOn, i.wantedOn)?.id === l.ageBracketId);
          const batch = candidates[0];
          reservedKind = lot ? 'LOT' : batch ? 'BATCH' : 'WAITLIST';
          reservedRef = lot?.id ?? batch?.id ?? null;
        }
      }
      ctx.db.orderLines.push({ id: newId(), orderId: o.id, breedId: l.breedId, product: l.product, ageBracketId: l.ageBracketId, sex: l.sex, quantity: l.quantity, unitPriceMinor: price, reservedKind, reservedRef });
    }
    if (i.deposit && i.deposit.amountMinor > 0) {
      ctx.db.payments.push({ id: newId(), ...ctx.stamp(), customerId, orderId: o.id, date: ctx.today, amountMinor: i.deposit.amountMinor, methodId: i.deposit.methodId, reference: i.deposit.reference ?? null, cancelledAt: null });
    }
    const name = ctx.db.customers.find((c) => c.id === customerId)?.name ?? '';
    ctx.log('Order', o.id, `a pris une commande de ${name}`, `/ventes/commandes/${o.id}`);
    return ctx.v.order(o);
  });
  r.post('/orders/:id/payments', (ctx) => {
    const o = by(ctx.db.orders, ctx.params['id'], 'Commande');
    const i = ctx.parse(paymentInput);
    const method = by(ctx.db.paymentMethods, i.methodId, 'Moyen de paiement');
    const p = { id: newId(), ...ctx.stamp(), customerId: o.customerId, orderId: o.id, date: i.date, amountMinor: i.amountMinor, methodId: method.id, reference: i.reference ?? null, cancelledAt: null };
    ctx.db.payments.push(p);
    const name = ctx.db.customers.find((c) => c.id === o.customerId)?.name ?? '';
    ctx.log('Payment', o.id, `a reçu ${i.amountMinor.toLocaleString('fr-FR')} F de ${name}`, `/ventes/commandes/${o.id}`);
    return ctx.v.order(o);
  });
  r.post('/payments/:id/cancel', (ctx) => {
    const p = by(ctx.db.payments, ctx.params['id'], 'Paiement');
    p.cancelledAt = ctx.now;
    ctx.touch(p);
    ctx.log('Payment', p.orderId ?? p.id, 'a annulé un paiement', p.orderId ? `/ventes/commandes/${p.orderId}` : null, 'UPDATE', (ctx.req.body as { reason?: string })?.reason ?? null);
    return { ok: true };
  });
  r.post('/orders/:id/deliveries', (ctx) => {
    const o = by(ctx.db.orders, ctx.params['id'], 'Commande');
    if (['CANCELLED', 'DELIVERED'].includes(o.status)) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Commande terminée');
    const i = ctx.parse(deliveryInput);
    const out: Array<{ lineId: string; quantity: number; lotId: string | null }> = [];
    for (const x of i.lines) {
      const line = by(ctx.db.orderLines, x.lineId, 'Ligne');
      if (ctx.v.deliveredOfLine(line.id) + x.quantity > line.quantity) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Plus que la quantité commandée');
      out.push({ lineId: line.id, quantity: x.quantity, lotId: deliverLine(ctx, line, x.quantity, i.date, null) });
    }
    ctx.db.deliveries.push({ id: newId(), ...ctx.stamp(), orderId: o.id, date: i.date, lines: out });
    refreshStatus(ctx, o);
    ctx.touch(o);
    ctx.log('Delivery', o.id, `a livré la commande ${o.code}`, `/ventes/commandes/${o.id}`, 'ACTION');
    return ctx.v.order(o);
  });
  r.post('/orders/:id/cancel', (ctx) => {
    const o = by(ctx.db.orders, ctx.params['id'], 'Commande');
    const i = ctx.parse(cancelOrderInput);
    // Les ventes rapides (quickSale) peuvent être annulées même si livrées ; les commandes classiques livrées, non.
    if (o.status === 'DELIVERED' && !o.quickSale) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Commande déjà livrée');
    // Reversal : restituer les sujets aux lots et les œufs au stock.
    for (const d of ctx.db.deliveries.filter((x) => x.orderId === o.id)) {
      for (const dl of d.lines) {
        const line = ctx.db.orderLines.find((l) => l.id === dl.lineId);
        if (line?.product === 'BIRD' && dl.lotId) {
          ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: dl.lotId, batchId: null, date: ctx.today, type: 'ADJUSTMENT', quantity: dl.quantity, detail: `Annulation ${o.code}` });
        }
      }
    }
    ctx.db.eggMovements = ctx.db.eggMovements.filter((m) => m.refId !== o.id);
    o.status = 'CANCELLED';
    o.cancelReason = i.reason;
    ctx.touch(o);
    if (i.refund) {
      const paid = ctx.v.order(o).paidMinor;
      if (paid > 0) ctx.db.payments.push({ id: newId(), ...ctx.stamp(), customerId: o.customerId, orderId: o.id, date: ctx.today, amountMinor: -paid, methodId: ctx.db.paymentMethods[0]!.id, reference: 'Remboursement', cancelledAt: null });
    }
    ctx.log('Order', o.id, `a annulé la commande ${o.code}`, `/ventes/commandes/${o.id}`, 'UPDATE', i.reason);
    return ctx.v.order(o);
  });
  r.post('/quick-sales', (ctx) => {
    const i = ctx.parse(quickSaleInput);
    let customerId: string;
    if (i.customerId || i.newCustomer) {
      customerId = findCustomer(ctx, i);
    } else {
      let anon = ctx.db.customers.find((c) => c.name === 'Client de passage');
      if (!anon) { anon = { id: newId(), ...ctx.stamp(), name: 'Client de passage', phone: null, zone: null, channelId: null, notes: null, anonymized: false }; ctx.db.customers.push(anon); }
      customerId = anon.id;
    }
    const o: DbOrder = { id: newId(), ...ctx.stamp(), code: `CMD-${ctx.today.slice(0, 4)}-${String(ctx.seq('order')).padStart(4, '0')}`, customerId, status: 'DELIVERED', wantedOn: i.date, notes: null, quickSale: true, cancelReason: null };
    ctx.db.orders.push(o);
    const line: DbOrderLine = { id: newId(), orderId: o.id, breedId: i.breedId, product: i.product, ageBracketId: i.ageBracketId, sex: 'MIXED', quantity: i.quantity, unitPriceMinor: i.unitPriceMinor, reservedKind: null, reservedRef: null };
    ctx.db.orderLines.push(line);
    const lotId = deliverLine(ctx, line, i.quantity, i.date, i.lotId ?? null);
    ctx.db.deliveries.push({ id: newId(), ...ctx.stamp(), orderId: o.id, date: i.date, lines: [{ lineId: line.id, quantity: i.quantity, lotId }] });
    ctx.db.payments.push({ id: newId(), ...ctx.stamp(), customerId, orderId: o.id, date: i.date, amountMinor: i.quantity * i.unitPriceMinor, methodId: i.methodId, reference: null, cancelledAt: null });
    ctx.log('Order', o.id, `a vendu ${i.quantity} ${i.product === 'BIRD' ? 'sujets' : 'œufs'} (${(i.quantity * i.unitPriceMinor).toLocaleString('fr-FR')} F)`, `/ventes/commandes/${o.id}`);
    return ctx.v.order(o);
  });

  // ---------------- Argent ----------------
  r.get('/expenses', (ctx) => {
    const month = ctx.req.query.get('month');
    return ctx.db.expenses.filter((e) => !month || month === 'all' || e.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => ctx.v.expense(e));
  });
  r.post('/expenses', (ctx) => {
    const i = ctx.parse(expenseInput);
    if (i.date > ctx.today) throw new ApiProblem(422, 'VALIDATION_FAILED', 'La date ne peut pas être dans le futur');
    if (i.paidById && !ctx.db.memberships.some((m) => m.userId === i.paidById && m.status === 'ACTIVE')) {
      throw new ApiProblem(422, 'VALIDATION_FAILED', 'Choisissez un membre actif de l’élevage');
    }
    const newItem = i.stock && 'newItem' in i.stock ? { id: newId(), ...ctx.stamp(), ...i.stock.newItem } : null;
    const item = i.stock && 'stockItemId' in i.stock ? by(ctx.db.stockItems, i.stock.stockItemId, 'Article') : newItem;
    const expectedKind = ({ FEED: 'FEED', VITAMINS: 'VITAMIN', MEDICINE: 'MEDICINE', VACCINES: 'VACCINE' } as const);
    const kind = expectedKind[i.category as keyof typeof expectedKind];
    if (item && kind && item.kind !== kind) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Choisissez un article du type correspondant');
    if (item && i.stock) {
      const quantity = i.stock.quantity;
      if (['KG', 'G', 'L', 'ML'].includes(item.unit)) {
        const open = ctx.db.stockUnits.find((u) => u.itemId === item.id && u.startedOn && !u.closedOn);
        if (open) {
          open.qty = Number(((open.qty ?? 0) + quantity).toFixed(3));
          ctx.touch(open);
        } else {
          ctx.db.stockUnits.push({ id: newId(), ...ctx.stamp(), itemId: item.id, addedOn: i.date, startedOn: i.date, closedOn: null, qty: quantity, remainingQty: null });
        }
      } else {
        if (!Number.isInteger(quantity) || quantity > 10000) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Indiquez un nombre entier de 1 à 10 000 unités');
        for (let n = 0; n < quantity; n++) {
          ctx.db.stockUnits.push({ id: newId(), ...ctx.stamp(), itemId: item.id, addedOn: i.date, startedOn: null, closedOn: null, qty: null, remainingQty: null });
        }
      }
      if (newItem) ctx.db.stockItems.push(newItem);
      ctx.log('StockUnit', item.id, `a ajouté ${quantity} ${item.unit} de ${item.name} suite à un achat`, `/stocks/${item.id}`, 'ACTION');
    }
    const e = { id: newId(), ...ctx.stamp(), date: i.date, category: i.category, amountMinor: i.amountMinor, description: i.description ?? null, supplierName: i.supplierName ?? null, paidBy: i.paidById ?? ctx.userId, funding: i.funding, status: 'CONFIRMED' as const, recurringId: null, allocationKind: i.allocation.kind, allocationRef: i.allocation.ref, stockItemId: item?.id ?? null };
    ctx.db.expenses.push(e);
    ctx.log('Expense', e.id, `a noté une dépense de ${i.amountMinor.toLocaleString('fr-FR')} F`, '/argent');
    return ctx.v.expense(e);
  });
  r.post('/expenses/:id/confirm', (ctx) => {
    const e = by(ctx.db.expenses, ctx.params['id'], 'Dépense');
    const body = (ctx.req.body ?? {}) as { amountMinor?: number; skip?: boolean };
    e.status = body.skip ? 'CANCELLED' : 'CONFIRMED';
    if (body.amountMinor) e.amountMinor = body.amountMinor;
    e.paidBy = ctx.userId;
    ctx.touch(e);
    ctx.log('Expense', e.id, body.skip ? 'a ignoré une dépense du mois' : 'a confirmé une dépense du mois', '/argent', 'UPDATE');
    return ctx.v.expense(e);
  });
  r.post('/expenses/:id/cancel', (ctx) => {
    const e = by(ctx.db.expenses, ctx.params['id'], 'Dépense');
    e.status = 'CANCELLED';
    ctx.touch(e);
    ctx.log('Expense', e.id, 'a annulé une dépense', '/argent', 'UPDATE', (ctx.req.body as { reason?: string })?.reason ?? null);
    return ctx.v.expense(e);
  });
  r.get('/recurring-expenses', (ctx) => ctx.db.recurring.map((x) => ({ id: x.id, label: x.label, category: x.category, amountMinor: x.amountMinor, dayOfMonth: x.dayOfMonth, active: x.active, meta: ctx.v.meta(x) })));
  r.post('/recurring-expenses', (ctx) => {
    const i = ctx.parse(recurringExpenseInput);
    const x = { id: newId(), ...ctx.stamp(), ...i, active: true };
    ctx.db.recurring.push(x);
    ctx.log('RecurringExpense', x.id, `a ajouté la dépense du mois « ${x.label} »`, '/argent');
    return { ...x, meta: ctx.v.meta(x) };
  }, 'admin');
  const cash = (ctx: Ctx) => {
    const opening = ctx.db.cashOpening ?? null;
    const personal = ctx.db.expenses.filter((e) => e.status === 'CONFIRMED' && e.funding === 'PERSONAL' && e.date <= ctx.today)
      .reduce((sum, e) => sum + e.amountMinor, 0);
    if (!opening) return cashSummary(null, [], personal);
    const within = (row: { date: string; createdAt: string }) => row.date >= opening.date && row.date <= ctx.today && row.createdAt > opening.recordedAt;
    const cashIds = new Set(ctx.db.paymentMethods.filter((m) => m.code === 'CASH').map((m) => m.id));
    const contributions = (ctx.db.cashContributions ?? []).filter((e) => !e.historical && e.date >= opening.date && e.date <= ctx.today);
    return cashSummary(opening, [
      ...ctx.db.expenses.filter((e) => within(e) && e.status === 'CONFIRMED' && e.funding === 'CASH')
        .map((e) => ({ id: e.id, date: e.date, recordedAt: e.createdAt, amountMinor: -e.amountMinor, label: e.description || 'Dépense payée en caisse' })),
      ...ctx.db.payments.filter((e) => within(e) && !e.cancelledAt && cashIds.has(e.methodId))
        .map((e) => ({ id: e.id, date: e.date, recordedAt: e.createdAt, amountMinor: e.amountMinor, label: 'Encaissement en espèces' })),
      ...contributions.map((e) => ({ id: e.id, date: e.date, recordedAt: e.createdAt, amountMinor: e.amountMinor,
        label: ['Apport · ' + ctx.v.actor(e.memberId).name, e.note].filter(Boolean).join(' · ') })),
    ], personal, contributions.reduce((sum, e) => sum + e.amountMinor, 0));
  };
  r.get('/money/cash', (ctx) => {
    const summary = cash(ctx);
    const pageText = ctx.req.query.get('page');
    if (pageText === null) return summary;
    const page = Number(pageText);
    const size = Number(ctx.req.query.get('pageSize') ?? 20);
    if (!/^\d+$/.test(pageText) || !Number.isSafeInteger(page) || page < 1 || page > 100000
        || !Number.isInteger(size) || size < 1 || size > 100) {
      throw new ApiProblem(422, 'VALIDATION_FAILED', 'Paramètres de pagination invalides.');
    }
    return cashMovementPage(summary, (page - 1) * size, size);
  });
  r.post('/money/cash/opening', (ctx) => {
    const i = ctx.parse(cashOpeningInput);
    if (ctx.db.cashOpening) throw new ApiProblem(409, 'INVALID_STATE', 'La caisse a déjà un solde d’ouverture.');
    ctx.db.cashOpening = { amountMinor: i.amountMinor, date: ctx.today, recordedAt: ctx.stamp().createdAt };
    return cash(ctx);
  });

  r.post('/money/cash/contributions', (ctx) => {
    const input = ctx.parse(cashContributionInput);
    const parsedDate = new Date(input.date + 'T00:00:00Z');
    if (Number.isNaN(+parsedDate) || parsedDate.toISOString().slice(0, 10) !== input.date || input.date > ctx.today) {
      throw new ApiProblem(422, 'VALIDATION_FAILED', 'Indique une date de versement valide, au plus tard aujourd’hui.');
    }
    if (!ctx.db.cashOpening) throw new ApiProblem(409, 'INVALID_STATE', 'Enregistre d’abord le solde d’ouverture.');
    if (!ctx.db.memberships.some((m) => m.userId === input.memberId && m.status === 'ACTIVE')) {
      throw new ApiProblem(422, 'VALIDATION_FAILED', 'Choisis un associé actif de l’élevage.');
    }
    const id = newId();
    (ctx.db.cashContributions ??= []).push({ ...input, id, historical: input.date < ctx.db.cashOpening.date, createdAt: ctx.stamp().createdAt });
    ctx.log('CashContribution', id, 'a enregistré un apport en espèces', '/argent/caisse');
    return cash(ctx);
  });

  r.get('/money/summary', (ctx): MoneySummary => {
    const month = ctx.req.query.get('month') ?? ctx.today.slice(0, 7);
    // Génère les dépenses récurrentes du mois à confirmer.
    for (const rec of ctx.db.recurring.filter((x) => x.active && /^\d{4}-\d{2}$/.test(month))) {
      const day = `${month}-${String(rec.dayOfMonth).padStart(2, '0')}`;
      if (day <= ctx.today && !ctx.db.expenses.some((e) => e.recurringId === rec.id && e.date.startsWith(month))) {
        ctx.db.expenses.push({ id: newId(), ...ctx.stamp(), createdBy: 'system', updatedBy: 'system', date: day, category: rec.category, amountMinor: rec.amountMinor, description: rec.label, supplierName: null, paidBy: null, status: 'PENDING_CONFIRMATION', recurringId: rec.id, allocationKind: 'GENERAL', allocationRef: null, stockItemId: null });
      }
    }
    const pays = ctx.db.payments.filter((p) => !p.cancelledAt && (month === 'all' || p.date.startsWith(month)));
    const exps = ctx.db.expenses.filter((e) => e.status === 'CONFIRMED' && (month === 'all' || e.date.startsWith(month)));
    const received = pays.reduce((a, p) => a + p.amountMinor, 0);
    const spent = exps.reduce((a, e) => a + e.amountMinor, 0);
    const cats = new Map<string, number>();
    exps.forEach((e) => cats.set(e.category, (cats.get(e.category) ?? 0) + e.amountMinor));
    const members = ctx.db.memberships.map((m) => ({
      member: ctx.v.actor(m.userId),
      receivedMinor: pays.filter((p) => p.createdBy === m.userId).reduce((a, p) => a + p.amountMinor, 0),
      paidMinor: exps.filter((e) => e.paidBy === m.userId).reduce((a, e) => a + e.amountMinor, 0),
    })).filter((x) => x.receivedMinor || x.paidMinor);
    return {
      month, receivedMinor: received, spentMinor: spent, balanceMinor: received - spent,
      pendingRecurring: ctx.db.expenses.filter((e) => e.status === 'PENDING_CONFIRMATION').map((e) => ctx.v.expense(e)),
      receivables: ctx.db.customers.map((c) => ({ c, o: ctx.db.orders.filter((o) => o.customerId === c.id && o.status !== 'CANCELLED').reduce((a, o) => a + ctx.v.order(o).restMinor, 0) })).filter((x) => x.o > 0).map((x) => ({ customerId: x.c.id, name: x.c.name, amountMinor: x.o })),
      byCategory: [...cats.entries()].map(([category, amountMinor]) => ({ category: category as MoneySummary['byCategory'][number]['category'], amountMinor })).sort((a, b) => b.amountMinor - a.amountMinor),
      byMember: members,
    };
  });

  // ---------------- Stocks ----------------
  r.get('/stock-items', (ctx) => ctx.db.stockItems.map((x) => ctx.v.stockItem(x)));
  r.get('/stock-items/:id', (ctx) => ctx.v.stockItem(by(ctx.db.stockItems, ctx.params['id'], 'Article')));
  r.post('/stock-items', (ctx) => {
    const i = ctx.parse(stockItemInput);
    const it = { id: newId(), ...ctx.stamp(), ...i };
    ctx.db.stockItems.push(it);
    ctx.log('StockItem', it.id, `a ajoute l'article ${it.name}`, '/stocks');
    return ctx.v.stockItem(it);
  });
  r.post('/stock-items/:id/add', (ctx) => {
    const it = by(ctx.db.stockItems, ctx.params['id'], 'Article');
    const i = ctx.parse(addUnitsInput);
    const isContinuous = ['KG', 'G', 'L', 'ML'].includes(it.unit);
    if (isContinuous) {
      if (!i.qty || i.qty <= 0) throw new ApiProblem(422, 'VALIDATION_FAILED', 'La quantite est requise.');
      const alreadyOpen = ctx.db.stockUnits.find((u) => u.itemId === it.id && u.startedOn && !u.closedOn);
      if (alreadyOpen) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Terminez la quantite en cours avant d\'en ajouter une nouvelle.');
      ctx.db.stockUnits.push({ id: newId(), ...ctx.stamp(), itemId: it.id, addedOn: i.date, startedOn: i.date, closedOn: null, qty: i.qty, remainingQty: null });
      ctx.log('StockUnit', it.id, `a ajoute ${i.qty} ${it.unit} de ${it.name}`, `/stocks/${it.id}`, 'ACTION');
    } else {
      const count = i.count ?? 1;
      for (let n = 0; n < count; n++) {
        ctx.db.stockUnits.push({ id: newId(), ...ctx.stamp(), itemId: it.id, addedOn: i.date, startedOn: null, closedOn: null, qty: null, remainingQty: null });
      }
      ctx.log('StockUnit', it.id, `a mis en reserve ${count} ${it.unit} de ${it.name}`, `/stocks/${it.id}`, 'ACTION');
    }
    return ctx.v.stockItem(it);
  });
  r.post('/stock-items/:id/start', (ctx) => {
    const it = by(ctx.db.stockItems, ctx.params['id'], 'Article');
    if (['KG', 'G', 'L', 'ML'].includes(it.unit)) throw new ApiProblem(400, 'VALIDATION_FAILED', 'Action non applicable aux unites continues.');
    const alreadyOpen = ctx.db.stockUnits.find((u) => u.itemId === it.id && u.startedOn && !u.closedOn);
    if (alreadyOpen) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Un sac est deja en cours. Terminez-le avant d\'en ouvrir un autre.');
    const nextPending = ctx.db.stockUnits.filter((u) => u.itemId === it.id && !u.startedOn && !u.closedOn).sort((a, b) => (a.addedOn < b.addedOn ? -1 : 1))[0];
    if (!nextPending) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Aucune unite en reserve. Ajoutez du stock d\'abord.');
    const i = ctx.parse(startUnitInput);
    if (i.date < nextPending.addedOn) throw new ApiProblem(422, 'VALIDATION_FAILED', `La date d'ouverture ne peut pas etre avant la date d'ajout (${nextPending.addedOn}).`);
    nextPending.startedOn = i.date;
    ctx.touch(nextPending);
    ctx.log('StockUnit', it.id, `a ouvert 1 ${it.unit} de ${it.name}`, `/stocks/${it.id}`, 'ACTION');
    return ctx.v.stockItem(it);
  });
  r.post('/stock-items/:id/close', (ctx) => {
    const it = by(ctx.db.stockItems, ctx.params['id'], 'Article');
    const openUnit = ctx.db.stockUnits.find((u) => u.itemId === it.id && u.startedOn && !u.closedOn);
    if (!openUnit) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Aucune unite en cours.');
    const i = ctx.parse(closeUnitInput);
    if (i.date < openUnit.startedOn!) throw new ApiProblem(422, 'VALIDATION_FAILED', `La date de fermeture ne peut pas etre avant la date d'ouverture (${openUnit.startedOn}).`);
    const isContinuous = ['KG', 'G', 'L', 'ML'].includes(it.unit);
    if (isContinuous && openUnit.qty !== null && i.remainingQty !== undefined && i.remainingQty > openUnit.qty) {
      throw new ApiProblem(422, 'VALIDATION_FAILED', `La quantite restante (${i.remainingQty}) ne peut pas depasser la quantite initiale (${openUnit.qty}).`);
    }
    openUnit.closedOn = i.date;
    if (isContinuous && i.remainingQty !== undefined) openUnit.remainingQty = i.remainingQty;
    ctx.touch(openUnit);
    ctx.log('StockUnit', it.id, `a ferme 1 ${it.unit} de ${it.name}`, `/stocks/${it.id}`, 'ACTION');
    return ctx.v.stockItem(it);
  });

  // ---------------- Santé ----------------
  r.get('/health/episodes', (ctx) => {
    const state = ctx.req.query.get('state');
    return ctx.db.episodes.filter((e) => state === 'open' ? !e.endedOn : state === 'done' ? !!e.endedOn : true)
      .sort((a, b) => (b.endedOn ?? b.startedOn).localeCompare(a.endedOn ?? a.startedOn) || a.id.localeCompare(b.id))
      .map((e) => ctx.v.episode(e));
  });
  r.get('/health/episodes/:id', (ctx) => ctx.v.episode(by(ctx.db.episodes, ctx.params['id'], 'Épisode')));
  r.post('/health/episodes', (ctx) => {
    const i = ctx.parse(episodeInput);
    if (i.target.kind === 'LOT') by(ctx.db.rearingLots, i.target.ref, 'Lot');
    else by(ctx.db.breederPools, i.target.ref, 'Groupe de reproducteurs');
    const e = { id: newId(), ...ctx.stamp(), targetKind: i.target.kind, targetRef: i.target.ref, startedOn: i.startedOn, endedOn: null, symptoms: i.symptoms, suspicion: i.suspicion ?? null, diagnosis: null, note: i.note ?? null };
    ctx.db.episodes.push(e);
    ctx.log('HealthEpisode', e.id, `a signalé un problème de santé sur ${ctx.v.episode(e).target.label}`, `/sante/episodes/${e.id}`);
    return ctx.v.episode(e);
  });
  r.post('/health/episodes/:id/treatments', (ctx) => {
    const e = by(ctx.db.episodes, ctx.params['id'], 'Épisode');
    const i = ctx.parse(treatmentInput);
    ctx.db.treatments.push({ id: newId(), ...ctx.stamp(), episodeId: e.id, date: i.date, productName: i.productName, dose: i.dose, adviceSource: i.adviceSource, durationDays: i.durationDays ?? null, withdrawalDays: i.withdrawalDays ?? null });
    ctx.log('Treatment', e.id, `a noté un traitement (${i.productName})`, `/sante/episodes/${e.id}`);
    return ctx.v.episode(e);
  });
  r.post('/health/episodes/:id/close', (ctx) => {
    const e = by(ctx.db.episodes, ctx.params['id'], 'Épisode');
    const body = (ctx.req.body ?? {}) as { date?: string; diagnosis?: string };
    e.endedOn = body.date ?? ctx.today;
    e.diagnosis = body.diagnosis ?? e.diagnosis;
    ctx.touch(e);
    ctx.log('HealthEpisode', e.id, 'a clos un épisode de santé', `/sante/episodes/${e.id}`, 'UPDATE');
    return ctx.v.episode(e);
  });
  r.get('/vaccinations', (ctx) => {
    const state = ctx.req.query.get('state');
    return ctx.db.vaccinations.filter((v) => ctx.db.rearingLots.find((l) => l.id === v.lotId)?.status === 'ACTIVE')
      .filter((v) => state === 'open' ? !v.doneOn : state === 'done' ? !!v.doneOn : true)
      .sort((a, b) => (state === 'done' ? (b.doneOn ?? '').localeCompare(a.doneOn ?? '') : a.dueOn.localeCompare(b.dueOn)) || a.id.localeCompare(b.id))
      .map((v) => ctx.v.vaccination(v));
  });
  r.post('/vaccinations/:id/done', (ctx) => {
    const v = by(ctx.db.vaccinations, ctx.params['id'], 'Vaccination');
    const i = ctx.parse(vaccinationDoneInput);
    v.doneOn = i.date;
    v.doneBy = ctx.userId;
    ctx.touch(v);
    const lot = ctx.db.rearingLots.find((l) => l.id === v.lotId);
    if (lot) ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, date: i.date, type: 'VACCINATION', quantity: ctx.v.lotCounts(lot).current, detail: v.vaccine, batchId: null });
    ctx.log('Vaccination', v.id, `a vacciné ${lot?.code ?? ''} (${v.vaccine})`, '/sante', 'ACTION');
    return ctx.v.vaccination(v);
  });

  // ---------------- Bilans ----------------
  r.get('/reports/overview', (ctx) => {
    const from = (ctx.req.query.get('from') ?? addDays(ctx.today, -90)) as LocalDate;
    const to = ctx.req.query.get('to') ?? ctx.today;
    const { db, v } = ctx;
    const byBreed = db.breeds.map((b) => {
      const rates = v.breedRates(b.id, from, to);
      const lots = db.rearingLots.filter((l) => l.breedId === b.id && l.hatchedOn >= from && l.hatchedOn <= to);
      const init = lots.reduce((a, l) => a + v.lotCounts(l).initial, 0);
      const lotIds = new Set(lots.map((lot) => lot.id));
      const deaths = db.lotEvents.filter((e) => e.type === 'DEATH' && lotIds.has(e.lotId) && e.date <= to).reduce((a, e) => a + e.quantity, 0);
      const collections = db.collections.filter((c) => c.breedId === b.id && c.date >= from && c.date <= to);
      let sold = 0;
      let birdsSold = 0;
      for (const delivery of db.deliveries) {
        if (delivery.date < from || delivery.date > to || db.orders.some((o) => o.id === delivery.orderId && o.status === 'CANCELLED')) continue;
        for (const item of delivery.lines) {
          const line = db.orderLines.find((l) => l.id === item.lineId && l.breedId === b.id);
          if (!line) continue;
          sold += item.quantity * line.unitPriceMinor;
          if (line.product === 'BIRD') birdsSold += item.quantity;
        }
      }
      return {
        breedId: b.id, name: b.name,
        eggs: collections.reduce((a, c) => a + c.collected, 0),
        fertility: rates.fertility, hatch: rates.hatch,
        mortality: init >= 20 ? { value: deaths / init, numerator: deaths, denominator: init, reason: null } : { value: null, numerator: deaths, denominator: init, reason: 'TOO_FEW' },
        salesMinor: sold, birdsSold,
      };
    });
    const totalPlaces = db.incubators.filter((i) => i.status === 'ACTIVE').reduce((a, i) => a + i.capacity, 0);
    const fert = byBreed[0]?.fertility.value ?? ctx.v.settings().defaultFertilityPercent / 100;
    const hatch = byBreed[0]?.hatch.value ?? ctx.v.settings().defaultHatchPercent / 100;
    const usablePerDay = db.breeds.reduce((a, b) => a + v.layingPerDay(b.id), 0);
    const p = db.breeds[0]?.params;
    const diag = p ? capacityDiagnostic({ totalPlaces, utilisation: ctx.v.settings().incubatorUtilisationPercent / 100, fertility: fert, hatchRate: hatch, usableEggsPerDay: usablePerDay, transferDay: p.hatchStartDay + 1, candlingDay: p.candlingDay }) : null;
    return { from, to, byBreed, capacity: diag, occupancyDays: p ? placeOccupancyDays(fert, p.hatchStartDay + 1, p.candlingDay) : null, expectedNextMonth: { kind: 'forecast', value: Math.floor(usablePerDay * 30 * fert * hatch), reliability: 'WEAK_HISTORY' } };
  });

}
