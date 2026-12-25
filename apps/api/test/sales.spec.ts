import { describe, expect, it, vi } from 'vitest';
import { addDays, type Client, production } from './client';
import { bracketFor, customer, freshFarm, lotOf, paymentMethod, rearingLot, sharedFarm } from './support-business';

vi.setConfig({ testTimeout: 180_000 });

/** Règles R-V (ventes) vérifiées par l'API réelle. */

/** Commande de `quantity` sujets d'un lot éclos hier (tranche d'âge « 1 jour »). */
async function birdOrder(c: Client, today: string, breedId: string, customerId: string, quantity: number, deposit?: { amountMinor: number; methodId: string }) {
  const br = await bracketFor(c, 1);
  return c.ok('POST', '/orders', {
    customerId, wantedOn: today, deposit,
    lines: [{ breedId, product: 'BIRD', ageBracketId: br.id, sex: 'MIXED', quantity, unitPriceMinor: 1500 }],
  });
}

const collectionOn = async (c: Client, date: string, id: string) => (await c.ok<any[]>('GET', `/egg-collections?date=${date}`)).find((x) => x.id === id);
const eggRow = async (c: Client, breedId: string, date: string, product: string) => (await c.ok<any[]>('GET', `/availability?breedId=${breedId}&date=${date}`)).find((r) => r.product === product);

describe('Ventes (R-V)', () => {
  it('R-V-5 une réservation ne modifie pas l’effectif physique ; une livraison le diminue', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed } = await rearingLot(c, today, 50);
    const cust = await customer(c);
    const order = await birdOrder(c, today, breed.id, cust.id, 10);
    expect(order.status).toBe('RESERVED');
    expect(order.lines[0].reservedOn).toEqual({ kind: 'LOT', ref: lot.id });
    let l = await lotOf(c, lot.id);
    expect(l.current).toBe(50);
    expect(l.reserved).toBe(10);
    const delivered = await c.ok('POST', `/orders/${order.id}/deliveries`, { date: today, lines: [{ lineId: order.lines[0].id, quantity: 4 }] });
    expect(delivered.status).toBe('PARTIALLY_DELIVERED');
    l = await lotOf(c, lot.id);
    expect(l.current).toBe(46);
    expect(l.sold).toBe(4);
    expect(l.reserved).toBe(6);
  });

  it('R-V-5 ventes simultanées d’un même lot : jamais plus que l’effectif', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed } = await rearingLot(c, today, 10);
    const method = await paymentMethod(c);
    const res = await Promise.all(Array.from({ length: 5 }, () => c.post('/quick-sales', { date: today, breedId: breed.id, product: 'BIRD', ageBracketId: null, quantity: 3, unitPriceMinor: 1000, methodId: method.id, lotId: lot.id })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(3);
    expect(res.filter((r) => r.status !== 201).every((r) => r.status === 409)).toBe(true);
    const l = await c.ok('GET', `/rearing-lots/${lot.id}`);
    expect(l.current).toBe(1);
    expect(l.sold).toBe(9);
  });

  it('R-V-3 commandes simultanées : jamais plus de sujets réservés que l’effectif du lot', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed } = await rearingLot(c, today, 10);
    const cust = await customer(c, 'Client pressé');
    const orders = await Promise.all(Array.from({ length: 5 }, () => birdOrder(c, today, breed.id, cust.id, 3).catch((e: Error) => e)));
    const l = await lotOf(c, lot.id);
    expect(l.reserved).toBeLessThanOrEqual(10);
    const onLot = orders.filter((o: any) => o?.lines?.some((x: any) => x.reservedOn?.kind === 'LOT' && x.reservedOn.ref === lot.id));
    expect(onLot.length).toBe(3);
  });

  it('R-V-4 une commande sur une éclosion à venir ne retire rien du stock présent', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group, incubator } = await rearingLot(c, today, 17);
    const col = await c.ok('POST', '/egg-collections', { date: addDays(today, -1), poolId: group.id, collected: 30, damaged: 0 });
    const batch = await c.ok('POST', `/incubators/${incubator.id}/batches`, { date: today, breedId: breed.id, sources: [{ collectionId: col.id, quantity: 30 }] });
    const day = await bracketFor(c, 1);
    const row = async (date: string) => (await c.ok<any[]>('GET', `/availability?breedId=${breed.id}&date=${date}`)).find((r) => r.ageBracketId === day.id);
    const outOn = batch.calendar.transferOn;
    const before = await row(outOn);
    const cust = await customer(c, 'Client patient');
    const order = await c.ok('POST', '/orders', { customerId: cust.id, wantedOn: outOn, lines: [{ breedId: breed.id, product: 'BIRD', ageBracketId: day.id, sex: 'MIXED', quantity: 6, unitPriceMinor: 2000 }] });
    expect(order.lines[0].reservedOn).toEqual({ kind: 'BATCH', ref: batch.id });
    expect(await row(today)).toMatchObject({ certain: 17, reserved: 0, available: 17, reservedLineIds: [] });
    expect(await row(outOn)).toMatchObject({ reserved: 6, available: before.available - 6, reservedLineIds: [order.lines[0].id] });
  });

  it('R-V-7 annulation : réservations libérées, acompte gardé en avoir client', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed } = await rearingLot(c, today, 30);
    const method = await paymentMethod(c);
    const cust = await customer(c, 'Client avoir');
    const order = await birdOrder(c, today, breed.id, cust.id, 10, { amountMinor: 5000, methodId: method.id });
    expect((await lotOf(c, lot.id)).reserved).toBe(10);
    // Le choix avoir / remboursement est obligatoire.
    expect((await c.post(`/orders/${order.id}/cancel`, { reason: 'Client parti' })).status).toBe(422);
    const cancelled = await c.ok('POST', `/orders/${order.id}/cancel`, { reason: 'Client parti', refund: false });
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.payments.every((p: any) => p.cancelledAt === null)).toBe(true);
    const l = await lotOf(c, lot.id);
    expect(l.reserved).toBe(0);
    expect(l.current).toBe(30);
    const row = (await c.ok<any[]>('GET', `/availability?breedId=${breed.id}&date=${today}`)).find((r) => r.ageBracketId === order.lines[0].ageBracketId);
    expect(row.reserved).toBe(0);
    // Acompte conservé : le client a une avance (solde négatif).
    expect((await c.ok('GET', `/customers/${cust.id}`)).balanceMinor).toBe(-5000);
  });

  it('R-V-7 annulation avec remboursement : l’acompte est rendu', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed } = await rearingLot(c, today, 30);
    const method = await paymentMethod(c);
    const cust = await customer(c, 'Client remboursé');
    const order = await birdOrder(c, today, breed.id, cust.id, 8, { amountMinor: 3000, methodId: method.id });
    const cancelled = await c.ok('POST', `/orders/${order.id}/cancel`, { reason: 'Rupture', refund: true });
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.paidMinor).toBe(0);
    expect(cancelled.payments.every((p: any) => p.cancelledAt !== null)).toBe(true);
    expect((await lotOf(c, lot.id)).reserved).toBe(0);
    expect((await c.ok('GET', `/customers/${cust.id}`)).balanceMinor).toBe(0);
  });

  it('R-V-10 une commande non payée n’est jamais comptée comme encaissement', async () => {
    const { c, today } = await freshFarm();
    const { breed, lot } = await rearingLot(c, today, 20);
    const method = await paymentMethod(c);
    const cust = await customer(c, 'Client à crédit');
    const order = await birdOrder(c, today, breed.id, cust.id, 10);
    await c.ok('POST', `/orders/${order.id}/deliveries`, { date: today, lines: [{ lineId: order.lines[0].id, quantity: 10 }] });
    let s = await c.ok('GET', '/money/summary');
    expect(s.receivedMinor).toBe(0);
    expect(s.receivables).toEqual([expect.objectContaining({ customerId: cust.id, amountMinor: 15000 })]);
    expect((await c.ok('GET', `/customers/${cust.id}`)).balanceMinor).toBe(15000);
    // Paiement partiel : seul ce qui est payé est encaissé.
    const paid = await c.ok('POST', `/orders/${order.id}/payments`, { date: today, amountMinor: 5000, methodId: method.id });
    s = await c.ok('GET', '/money/summary');
    expect(s.receivedMinor).toBe(5000);
    expect(s.receivables[0].amountMinor).toBe(10000);
    // Un paiement annulé n'est plus un encaissement.
    await c.ok('POST', `/payments/${paid.payments[0].id}/cancel`, { reason: 'Chèque refusé' });
    s = await c.ok('GET', '/money/summary');
    expect(s.receivedMinor).toBe(0);
    // Un don (prix 0) n'encaisse rien.
    await c.ok('POST', '/quick-sales', { date: today, breedId: breed.id, product: 'BIRD', ageBracketId: null, quantity: 1, unitPriceMinor: 0, methodId: method.id, lotId: lot.id });
    expect((await c.ok('GET', '/money/summary')).receivedMinor).toBe(0);
  });

  it('R-V-11 disponible en œufs = stock valide à D + ponte prévue (prévision) − réservations', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const method = await paymentMethod(c);
    void method;
    await c.ok('POST', '/egg-collections', { date: addDays(today, -10), poolId: group.id, collected: 30, damaged: 0 });
    await c.ok('POST', '/egg-collections', { date: addDays(today, -2), poolId: group.id, collected: 42, damaged: 2 });
    // Ponte moyenne sur 14 jours = (30 + 40) / 14 = 5 œufs utilisables par jour.
    let hatching = await eggRow(c, breed.id, today, 'HATCHING_EGG');
    expect(hatching.certain).toBe(40); // les œufs de J-10 sont trop vieux pour couver
    expect(hatching.forecast).toBe(0);
    expect(hatching.includesForecast).toBe(false);
    // Chaque œuf compte une seule fois : 30 trop vieux à manger, 40 à couver.
    expect((await eggRow(c, breed.id, today, 'TABLE_EGG')).certain).toBe(30);
    hatching = await eggRow(c, breed.id, addDays(today, 3), 'HATCHING_EGG');
    expect(hatching.certain).toBe(40);
    expect(hatching.forecast).toBe(15);
    expect(hatching.includesForecast).toBe(true);
    expect(hatching.available).toBe(55);
    // À J+6 les œufs de J-2 ont 8 jours : plus valides pour couver.
    expect((await eggRow(c, breed.id, addDays(today, 6), 'HATCHING_EGG')).certain).toBe(0);
    // Une réservation diminue le disponible.
    const cust = await customer(c, 'Client œufs');
    await c.ok('POST', '/orders', { customerId: cust.id, wantedOn: addDays(today, 3), lines: [{ breedId: breed.id, product: 'HATCHING_EGG', ageBracketId: null, sex: 'MIXED', quantity: 10, unitPriceMinor: 150 }] });
    hatching = await eggRow(c, breed.id, addDays(today, 3), 'HATCHING_EGG');
    expect(hatching.reserved).toBe(10);
    expect(hatching.available).toBe(45);
    // 50 œufs à manger : 30 trop vieux + 20 pris sur les œufs à couver, donc réservés et non en attente.
    const table = await c.ok('POST', '/orders', { customerId: cust.id, wantedOn: today, lines: [{ breedId: breed.id, product: 'TABLE_EGG', ageBracketId: null, sex: 'MIXED', quantity: 50, unitPriceMinor: 100 }] });
    expect(table.lines[0].reservedOn.kind).toBe('EGGS');
    expect((await eggRow(c, breed.id, today, 'TABLE_EGG')).available).toBe(0);
    expect((await eggRow(c, breed.id, today, 'HATCHING_EGG')).available).toBe(10);
  });

  it('R-V-12 une livraison d’œufs sort des collectes les plus anciennes d’abord (FIFO)', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const method = await paymentMethod(c);
    const old = await c.ok('POST', '/egg-collections', { date: addDays(today, -3), poolId: group.id, collected: 20, damaged: 0 });
    const recent = await c.ok('POST', '/egg-collections', { date: addDays(today, -1), poolId: group.id, collected: 20, damaged: 0 });
    await c.ok('POST', '/quick-sales', { date: today, breedId: breed.id, product: 'TABLE_EGG', ageBracketId: null, quantity: 25, unitPriceMinor: 100, methodId: method.id });
    expect((await collectionOn(c, addDays(today, -3), old.id)).available).toBe(0);
    expect((await collectionOn(c, addDays(today, -1), recent.id)).available).toBe(15);
    // Ventes simultanées : jamais plus que le stock.
    const res = await Promise.all(Array.from({ length: 4 }, () => c.post('/quick-sales', { date: today, breedId: breed.id, product: 'TABLE_EGG', ageBracketId: null, quantity: 6, unitPriceMinor: 100, methodId: method.id })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(2);
    expect((await collectionOn(c, addDays(today, -1), recent.id)).available).toBe(3);
  });

  it('R-V-12 œufs à couver vendus : seulement des collectes fécondées et assez fraîches (R-P-10, R-P-11)', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const method = await paymentMethod(c);
    const tooOld = await c.ok('POST', '/egg-collections', { date: addDays(today, -9), poolId: group.id, collected: 20, damaged: 0 });
    const fresh = await c.ok('POST', '/egg-collections', { date: addDays(today, -1), poolId: group.id, collected: 10, damaged: 0 });
    const sale = (quantity: number, product = 'HATCHING_EGG', breedId = breed.id) => c.post('/quick-sales', { date: today, breedId, product, ageBracketId: null, quantity, unitPriceMinor: 150, methodId: method.id });
    expect((await sale(12)).status).toBe(409);
    expect((await sale(8)).status).toBe(201);
    expect((await collectionOn(c, addDays(today, -9), tooOld.id)).available).toBe(20);
    expect((await collectionOn(c, addDays(today, -1), fresh.id)).available).toBe(2);
    // Groupe sans coq : œufs non fécondés, jamais vendus à couver (mais à manger, oui).
    const b2 = await c.ok('POST', '/breeds', { name: `Race sans coq ${Date.now()}`, shortCode: `SC${Math.floor(Math.random() * 900 + 100)}`, params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } });
    const g2 = await c.ok('POST', `/breeds/${b2.id}/breeder-pool/add`, { date: addDays(today, -60), type: 'PURCHASE', males: 0, females: 2, hatchedOn: addDays(today, -300) });
    const nf = await c.ok('POST', '/egg-collections', { date: addDays(today, -1), poolId: g2.id, collected: 10, damaged: 0 });
    expect(nf.fertility).toBe('NON_FERTILE');
    expect((await sale(1, 'HATCHING_EGG', b2.id)).status).toBe(409);
    expect((await sale(4, 'TABLE_EGG', b2.id)).status).toBe(201);
  });
});
