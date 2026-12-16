import {
  addDays,
  diffDays,
  eggLotCode,
  lotPeriodFor,
  STARTER_BREED_PARAMS,
  STARTER_EGG_SETTINGS,
  type LocalDate,
} from '@guettgui/domain';
import { STARTER_FARM_EXTRA } from './reference';
import { DB_SCHEMA, newId, type Audit, type Db, type DbBatch, type DbCollection } from './db';

/**
 * Données d'exemple du mode démo : un élevage sénégalais à deux races, datées
 * par rapport à aujourd'hui pour que tout le cycle soit visible (mirage du jour,
 * poussins à sortir, éclosion à venir, commande en retard…).
 * Comptes de démonstration : mot de passe commun « demo1234 ».
 */
export const DEMO_PASSWORD = 'demo1234';

export function seedDb(today: LocalDate): Db {
  const at = (d: LocalDate, hm = '08:00') => `${d}T${hm}:00.000Z`;
  const users = {
    moussa: { id: newId(), fullName: 'Moussa Diop', email: 'moussa@demo.sn', phone: '+221771112233', password: DEMO_PASSWORD, language: null },
    awa: { id: newId(), fullName: 'Awa Ndiaye', email: 'awa@demo.sn', phone: '+221772223344', password: DEMO_PASSWORD, language: null },
    ibrahima: { id: newId(), fullName: 'Ibrahima Fall', email: 'ibrahima@demo.sn', phone: '+221773334455', password: DEMO_PASSWORD, language: null },
    khady: { id: newId(), fullName: 'Khady Sow', email: 'khady@demo.sn', phone: '+221774445566', password: DEMO_PASSWORD, language: null },
  };
  const audit = (by: string, d: LocalDate, hm = '08:00'): Audit => ({ createdAt: at(d, hm), createdBy: by, updatedAt: at(d, hm), updatedBy: by, version: 1 });
  const M = users.moussa.id;
  const A = users.awa.id;
  const I = users.ibrahima.id;
  const start = addDays(today, -90);

  const db: Db = {
    schema: DB_SCHEMA,
    users: Object.values(users),
    farm: {
      id: newId(),
      ...audit(M, start),
      name: 'Ferme Guett Gui',
      countryCode: 'SN',
      currencyCode: 'XOF',
      locale: 'fr-SN',
      timezone: 'Africa/Dakar',
      defaultLanguage: 'fr',
      settings: { ...STARTER_EGG_SETTINGS, ...STARTER_FARM_EXTRA, femalesPerMaleTarget: 4, femalesPerMaleMax: 5, maleOriginPreference: 'PURCHASE', femaleOriginPreference: 'IN_HOUSE', traySize: 30, vaccinationPlan: [{ vaccine: 'Newcastle', ageDays: 0 }, { vaccine: 'Gumboro', ageDays: 14 }, { vaccine: 'Newcastle (rappel)', ageDays: 21 }] },
    },
    memberships: [
      { id: newId(), ...audit(M, start), userId: M, role: 'ADMIN', status: 'ACTIVE', lastSeenAt: at(today, '11:20') },
      { id: newId(), ...audit(M, start), userId: A, role: 'MANAGER', status: 'ACTIVE', lastSeenAt: at(today, '08:01') },
      { id: newId(), ...audit(M, start), userId: I, role: 'MANAGER', status: 'ACTIVE', lastSeenAt: at(today, '13:02') },
      { id: newId(), ...audit(M, addDays(today, -20)), userId: users.khady.id, role: 'VIEWER', status: 'ACTIVE', lastSeenAt: null },
    ],
    invitations: [],
    breeds: [],
    breederPools: [],
    breederPoolEvents: [],
    eggLots: [],
    collections: [],
    eggMovements: [],
    incubators: [],
    turnings: [],
    batches: [],
    batchSources: [],
    candlings: [],
    removals: [],
    hatches: [],
    housings: [],
    rearingLots: [],
    lotEvents: [],
    channels: [],
    paymentMethods: [],
    customers: [],
    brackets: [],
    prices: [],
    orders: [],
    orderLines: [],
    deliveries: [],
    payments: [],
    expenses: [],
    recurring: [],
    stockItems: [],
    stockUnits: [],
    episodes: [],
    treatments: [],
    vaccinations: [],
    alertStates: [],
    audit: [],
    idempotency: [],
    seq: {},
  };
  const log = (actorId: string, d: LocalDate, hm: string, entityType: string, entityId: string, summary: string, route: string | null, action: 'CREATE' | 'UPDATE' | 'ACTION' = 'CREATE') => {
    db.audit.push({ id: newId(), at: at(d, hm), actorId, entityType, entityId, action, summary, reason: null, changes: [], route });
  };

  // Races créées par l'éleveur (aucune n'est imposée par l'application).
  const gol = { id: newId(), ...audit(M, start), name: 'Goliath', shortCode: 'GOL', params: { ...STARTER_BREED_PARAMS, maturityDays: 180 }, notes: null, active: true };
  const rbw = { id: newId(), ...audit(M, start), name: 'Rainbow', shortCode: 'RBW', params: { ...STARTER_BREED_PARAMS, maturityDays: 150 }, notes: null, active: true };
  db.breeds.push(gol, rbw);

  // Pools de reproducteurs (un par race).
  const poolGol = { id: newId(), ...audit(M, start), breedId: gol.id, maleCount: 2, femaleCount: 7, status: 'ACTIVE' as const };
  const poolRbw = { id: newId(), ...audit(M, start), breedId: rbw.id, maleCount: 1, femaleCount: 4, status: 'ACTIVE' as const };
  db.breederPools.push(poolGol, poolRbw);
  db.breederPoolEvents.push(
    { id: newId(), ...audit(M, start), poolId: poolGol.id, date: start, type: 'PURCHASE' as const, sex: 'MALE' as const, quantity: 2, subGroup: null, reason: null },
    { id: newId(), ...audit(M, start), poolId: poolGol.id, date: start, type: 'PURCHASE' as const, sex: 'FEMALE' as const, quantity: 7, subGroup: null, reason: null },
    { id: newId(), ...audit(M, start), poolId: poolRbw.id, date: start, type: 'PURCHASE' as const, sex: 'MALE' as const, quantity: 1, subGroup: null, reason: null },
    { id: newId(), ...audit(M, start), poolId: poolRbw.id, date: start, type: 'PURCHASE' as const, sex: 'FEMALE' as const, quantity: 4, subGroup: null, reason: null },
  );

  // Collectes de ponte : on simule les anciens groupes A/B/C via des tranches de perDay.
  const colGroups = [
    { poolId: poolGol.id, breedId: gol.id, males: 2, perDay: [4, 5, 5, 6, 5], alwaysActive: true, code: 'A' },
    { poolId: poolRbw.id, breedId: rbw.id, males: 1, perDay: [4, 4, 3, 5, 4], alwaysActive: true, code: 'B' },
    { poolId: poolGol.id, breedId: gol.id, males: 0, perDay: [2, 3, 3, 2, 3], alwaysActive: false, code: 'C' },
  ];

  // Ponte quotidienne sur 75 jours (groupe C sans coq depuis 10 jours → œufs non fécondés).
  const lotSeq: Record<string, number> = {};
  const openLots: Record<string, { id: string; startDate: LocalDate; endDate: LocalDate; lotDays: number }> = {};
  const settings = db.farm.settings;
  for (let back = 75; back >= 0; back--) {
    const d = addDays(today, -back);
    for (const [gi, g] of colGroups.entries()) {
      if (back === 0 && g.code !== 'B') continue; // aujourd'hui : seul le pool Rainbow est saisi
      if (!g.alwaysActive && back > 10) continue;
      const collected = g.perDay[(back + gi) % g.perDay.length] ?? 4;
      const damaged = (back + gi) % 9 === 0 ? 1 : 0;
      const key = `${g.breedId}`;
      const { period, isNew } = lotPeriodFor(d, settings.eggLotDays, openLots[key] ?? null);
      if (isNew) {
        const year = Number(d.slice(0, 4));
        const breed = g.breedId === gol.id ? gol : rbw;
        lotSeq[key] = (lotSeq[key] ?? 0) + 1;
        const lot = { id: newId(), ...audit(A, d, '07:40'), code: eggLotCode(breed.shortCode, year, lotSeq[key]!), breedId: g.breedId, poolId: null, startDate: period.startDate, endDate: period.endDate, lotDays: period.lotDays };
        db.eggLots.push(lot);
        openLots[key] = { id: lot.id, ...period };
      }
      const by = back % 3 === 0 ? I : A;
      const hm = back === 0 ? '07:42' : '07:45';
      const c: DbCollection = { id: newId(), ...audit(by, d, hm), date: d, poolId: g.poolId, breedId: g.breedId, collected, damaged, fertility: g.males > 0 ? 'FERTILE_EXPECTED' : 'NON_FERTILE', lotId: openLots[key]!.id, notes: null };
      db.collections.push(c);
      if (back <= 1) log(by, d, hm, 'EggCollection', c.id, `a saisi la ponte du pool ${g.code} (${collected} oeufs)`, '/oeufs');
    }
  }
  db.seq['eggLot'] = Math.max(...Object.values(lotSeq));
  for (const [k, v] of Object.entries(lotSeq)) db.seq[`eggLot:${k}`] = v;

  const usable = (c: DbCollection) => c.collected - c.damaged;
  const avail = (c: DbCollection) => usable(c) - db.eggMovements.filter((m) => m.collectionId === c.id).reduce((a, m) => a + m.quantity, 0);
  const move = (c: DbCollection, d: LocalDate, type: Db['eggMovements'][number]['type'], q: number, by: string, refId: string | null = null) => {
    if (q <= 0) return;
    db.eggMovements.push({ id: newId(), ...audit(by, d), collectionId: c.id, date: d, type, quantity: q, refId, reason: null });
  };

  // Couveuses.
  const c1 = { id: newId(), ...audit(M, start), name: 'Couveuse 1', type: 'AUTOMATIC' as const, capacity: 56, turnsPerDay: 0, status: 'ACTIVE' as const };
  const c2 = { id: newId(), ...audit(M, start), name: 'Couveuse 2', type: 'MANUAL' as const, capacity: 30, turnsPerDay: 3, status: 'ACTIVE' as const };
  db.incubators.push(c1, c2);

  // Bâtiments.
  const p1 = { id: newId(), ...audit(M, start), name: 'Poussinière 1', kind: 'BROODER' as const, capacity: 60 };
  const p2 = { id: newId(), ...audit(M, start), name: 'Poussinière 2', kind: 'BROODER' as const, capacity: 40 };
  const gr = { id: newId(), ...audit(M, start), name: 'Croissance', kind: 'GROWER' as const, capacity: 80 };
  db.housings.push(p1, p2, gr);

  // Chargements simulés de bout en bout.
  let batchNo = 7;
  let lotNo: Record<string, number> = {};
  const loadBatch = (incubatorId: string, breed: typeof gol, loadedOn: LocalDate, wanted: number, by: string): DbBatch => {
    const b: DbBatch = { id: newId(), ...audit(by, loadedOn, '09:10'), number: ++batchNo, incubatorId, breedId: breed.id, loadedOn, params: { ...breed.params }, status: 'INCUBATING', closedOn: null, overrideReason: null };
    db.batches.push(b);
    let rest = wanted;
    const pool = db.collections
      .filter((c) => c.breedId === breed.id && c.fertility === 'FERTILE_EXPECTED' && c.date < loadedOn && diffDays(loadedOn, c.date) <= settings.hatchingMaxAgeDays)
      .sort((x, y) => (x.date < y.date ? -1 : 1));
    for (const c of pool) {
      if (rest === 0) break;
      const q = Math.min(avail(c), rest);
      if (q <= 0) continue;
      db.batchSources.push({ id: newId(), batchId: b.id, collectionId: c.id, quantity: q, ageDays: diffDays(loadedOn, c.date) });
      move(c, loadedOn, 'INCUBATION', q, by, b.id);
      rest -= q;
    }
    if (rest > 0) throw new Error(`Seed : pas assez d'œufs pour le chargement ${b.number}`);
    return b;
  };
  const candle = (b: DbBatch, fertile: number, clear: number, dead: number, by: string) => {
    const d = addDays(b.loadedOn, b.params.candlingDay);
    const examined = fertile + clear + dead;
    db.candlings.push({ id: newId(), ...audit(by, d, '10:00'), batchId: b.id, date: d, examined, fertile, clear, dead, doubtful: 0 });
    if (clear) db.removals.push({ id: newId(), ...audit(by, d, '10:02'), batchId: b.id, date: d, day: b.params.candlingDay, quantity: clear, reason: 'INFERTILE', note: null, atClose: false });
    if (dead) db.removals.push({ id: newId(), ...audit(by, d, '10:02'), batchId: b.id, date: d, day: b.params.candlingDay, quantity: dead, reason: 'EARLY_DEATH', note: null, atClose: false });
  };
  const hatch = (b: DbBatch, alive: number, by: string, offset = 0) => {
    const d = addDays(b.loadedOn, b.params.hatchStartDay + offset);
    db.hatches.push({ id: newId(), ...audit(by, d, '06:30'), batchId: b.id, date: d, alive, weak: 0, deadAtHatch: 0 });
    b.status = 'HATCHING';
  };
  const transfer = (b: DbBatch, quantity: number, housingId: string, by: string) => {
    const breed = b.breedId === gol.id ? gol : rbw;
    const d = addDays(b.loadedOn, b.params.hatchStartDay + 1);
    const hatchedOn = addDays(b.loadedOn, b.params.hatchStartDay);
    lotNo[breed.id] = (lotNo[breed.id] ?? 18) + 1;
    const lot = { id: newId(), ...audit(by, d, '07:30'), code: `P-${breed.shortCode}-${d.slice(0, 4)}-${String(lotNo[breed.id]).padStart(3, '0')}`, breedId: breed.id, hatchedOn, housingId, sex: 'MIXED' as const, goal: 'MIXED' as const, status: 'ACTIVE' as const, parentId: null };
    db.rearingLots.push(lot);
    db.lotEvents.push({ id: newId(), ...audit(by, d, '07:30'), lotId: lot.id, date: d, type: 'TRANSFER_IN', quantity, detail: null, batchId: b.id });
    db.lotEvents.push({ id: newId(), ...audit(by, d, '07:35'), lotId: lot.id, date: d, type: 'VACCINATION', quantity, detail: 'Newcastle (J1)', batchId: null });
    db.vaccinations.push({ id: newId(), ...audit(by, d), lotId: lot.id, vaccine: 'Newcastle', dueOn: d, doneOn: d, doneBy: by });
    db.vaccinations.push({ id: newId(), ...audit(by, d), lotId: lot.id, vaccine: 'Gumboro', dueOn: addDays(hatchedOn, 14), doneOn: diffDays(today, addDays(hatchedOn, 14)) > 0 ? addDays(hatchedOn, 14) : null, doneBy: diffDays(today, addDays(hatchedOn, 14)) > 0 ? by : null });
    db.vaccinations.push({ id: newId(), ...audit(by, d), lotId: lot.id, vaccine: 'Newcastle (rappel)', dueOn: addDays(hatchedOn, 21), doneOn: diffDays(today, addDays(hatchedOn, 21)) > 0 ? addDays(hatchedOn, 21) : null, doneBy: diffDays(today, addDays(hatchedOn, 21)) > 0 ? by : null });
    return lot;
  };
  const close = (b: DbBatch, breakdown: Array<[string, number]>, by: string) => {
    const d = addDays(b.loadedOn, b.params.closeDay);
    for (const [reason, q] of breakdown) db.removals.push({ id: newId(), ...audit(by, d, '09:00'), batchId: b.id, date: d, day: b.params.closeDay, quantity: q, reason, note: null, atClose: true });
    b.status = 'CLOSED';
    b.closedOn = d;
  };

  const b8 = loadBatch(c1.id, rbw, addDays(today, -66), 18, A);
  candle(b8, 16, 2, 0, A);
  hatch(b8, 15, I);
  const lot20 = transfer(b8, 15, gr.id, I);
  close(b8, [['DEAD_IN_SHELL', 1]], A);

  const b9 = loadBatch(c1.id, gol, addDays(today, -50), 20, M);
  candle(b9, 17, 3, 0, A);
  hatch(b9, 13, A);
  const lot19 = transfer(b9, 13, gr.id, A);
  close(b9, [['DEAD_IN_SHELL', 2], ['LATE_DEATH', 2]], A);

  const b10 = loadBatch(c1.id, gol, addDays(today, -37), 20, A);
  candle(b10, 17, 3, 0, I);
  hatch(b10, 14, A);
  const lot21 = transfer(b10, 14, p1.id, A);
  close(b10, [['DEAD_IN_SHELL', 2], ['LATE_DEATH', 1]], M);

  const b11 = loadBatch(c1.id, gol, addDays(today, -22), 20, I);
  candle(b11, 18, 2, 0, A);
  hatch(b11, 17, A, 0);

  const b12 = loadBatch(c1.id, gol, addDays(today, -18), 28, A);
  candle(b12, 26, 1, 1, I);

  const b13 = loadBatch(c2.id, gol, addDays(today, -7), 12, A);
  const b14 = loadBatch(c2.id, rbw, addDays(today, -2), 10, I);
  db.seq['batch'] = batchNo;
  db.seq['rearingLot'] = Math.max(...Object.values(lotNo));
  for (const [k, v] of Object.entries(lotNo)) db.seq[`rearingLot:${k}`] = v;
  log(A, addDays(today, -7), '09:10', 'IncubationBatch', b13.id, `a chargé ${12} œufs dans la Couveuse 2`, `/chargements/${b13.id}`);
  log(I, addDays(today, -2), '09:10', 'IncubationBatch', b14.id, `a chargé ${10} œufs dans la Couveuse 2`, `/chargements/${b14.id}`);
  log(A, addDays(today, -1), '06:30', 'IncubationBatch', b11.id, `a noté 17 éclosions (n° ${b11.number})`, `/chargements/${b11.id}`);

  // Œufs anciens : consommés, vendus, ou périmés (on garde une collecte trop vieuse pour l'exemple).
  let keptExpired = false;
  for (const c of db.collections) {
    const age = diffDays(today, c.date);
    const left = avail(c);
    if (left <= 0) continue;
    if (age > settings.hatchingMaxAgeDays) {
      if (!keptExpired && age === settings.hatchingMaxAgeDays + 1 && c.fertility === 'FERTILE_EXPECTED') {
        keptExpired = true;
        continue;
      }
      const d = addDays(c.date, Math.min(age, 9));
      if (c.fertility === 'NON_FERTILE' || age % 2 === 0) move(c, d, 'SALE_TABLE', left, M);
      else move(c, d, 'HOUSEHOLD', left, A);
    }
  }

  // Lots d'élevage : décès et mouvements.
  db.lotEvents.push({ id: newId(), ...audit(I, addDays(today, -10), '17:00'), lotId: lot21.id, date: addDays(today, -10), type: 'DEATH', quantity: 1, detail: 'Faiblesse', batchId: null });
  db.lotEvents.push({ id: newId(), ...audit(A, addDays(today, -40), '08:00'), lotId: lot20.id, date: addDays(today, -40), type: 'DEATH', quantity: 2, detail: 'Écrasés', batchId: null });
  db.lotEvents.push({ id: newId(), ...audit(A, addDays(today, -20), '08:00'), lotId: lot19.id, date: addDays(today, -20), type: 'DEATH', quantity: 1, detail: null, batchId: null });

  // Ventes : canaux, moyens de paiement (profil Sénégal), tranches d'âge, prix par race.
  const ch = (code: string, label: string) => ({ id: newId(), ...audit(M, start), code, label, active: true });
  const chSocial = ch('SOCIAL', 'Réseaux sociaux');
  const chNeighbour = ch('NEIGHBOURHOOD', 'Quartier');
  const chCall = ch('CALL', 'Appel direct');
  db.channels.push(chSocial, chNeighbour, chCall, ch('WORD_OF_MOUTH', 'Bouche-à-oreille'), ch('OTHER', 'Autre'));
  const pm = (code: string, label: string, requiresReference: boolean) => ({ id: newId(), ...audit(M, start), code, label, requiresReference, active: true });
  const cash = pm('CASH', 'Espèces', false);
  const wave = pm('WAVE', 'Wave', true);
  const om = pm('ORANGE_MONEY', 'Orange Money', true);
  db.paymentMethods.push(cash, wave, om, pm('FREE_MONEY', 'Free Money', true), pm('BANK_TRANSFER', 'Virement', true), pm('OTHER', 'Autre', false));
  const br = (code: string, label: string, minDays: number, maxDays: number | null) => ({ id: newId(), code, label, minDays, maxDays });
  const b1j = br('1D', '1 jour', 0, 3);
  const b1s = br('1W', '1 semaine', 4, 13);
  const b1m = br('1M', '1 mois', 14, 59);
  const bad = br('AD', 'Adulte', 60, null);
  db.brackets.push(b1j, b1s, b1m, bad);

  // Prix de référence génériques (valables pour toutes les races).
  const price = (breedId: string | null, product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG', ageBracketId: string | null, unitPriceMinor: number) => ({
    id: newId(), ...audit(M, start), breedId, product, ageBracketId, sex: 'MIXED' as const, unitPriceMinor, validFrom: start, validTo: null as string | null,
  });
  db.prices.push(
    price(null, 'BIRD', b1j.id, 2000),
    price(null, 'BIRD', b1s.id, 3500),
    price(null, 'BIRD', b1m.id, 5000),
    price(null, 'BIRD', bad.id, 8000),
    price(null, 'HATCHING_EGG', null, 100),
    price(null, 'TABLE_EGG', null, 150),
  );

  const cust = (name: string, phone: string, zone: string, channelId: string, by: string, d: LocalDate) => {
    const c = { id: newId(), ...audit(by, d), name, phone, zone, channelId, notes: null, anonymized: false };
    db.customers.push(c);
    return c;
  };
  const fatou = cust('Fatou Ndiaye', '+221775556677', 'Keur Massar', chNeighbour.id, A, addDays(today, -30));
  const cheikh = cust('Cheikh Sarr', '+221766667788', 'Rufisque', chSocial.id, M, addDays(today, -9));
  const mame = cust('Mame Diarra', '+221707778899', 'Pikine', chCall.id, I, addDays(today, -15));

  let orderNo = 39;
  const order = (customerId: string, wantedOn: LocalDate, status: Db['orders'][number]['status'], by: string, d: LocalDate, quickSale = false) => {
    const o = { id: newId(), ...audit(by, d, '10:15'), code: `CMD-${d.slice(0, 4)}-${String(++orderNo).padStart(3, '0')}`, customerId, status, wantedOn, notes: null, quickSale, cancelReason: null };
    db.orders.push(o);
    return o;
  };
  const line = (orderId: string, breedId: string, product: 'BIRD' | 'HATCHING_EGG' | 'TABLE_EGG', ageBracketId: string | null, quantity: number, unit: number, reservedKind: Db['orderLines'][number]['reservedKind'], reservedRef: string | null) => {
    const l = { id: newId(), orderId, breedId, product, ageBracketId, sex: 'MIXED' as const, quantity, unitPriceMinor: unit, reservedKind, reservedRef };
    db.orderLines.push(l);
    return l;
  };
  const pay = (customerId: string, orderId: string | null, d: LocalDate, hm: string, amount: number, methodId: string, by: string, reference: string | null = null) =>
    db.payments.push({ id: newId(), ...audit(by, d, hm), customerId, orderId, date: d, amountMinor: amount, methodId, reference, cancelledAt: null });

  // Commande livrée (œufs de consommation).
  const o40 = order(mame.id, addDays(today, -14), 'DELIVERED', I, addDays(today, -15));
  const l40 = line(o40.id, gol.id, 'TABLE_EGG', null, 30, 150, 'EGGS', null);
  db.deliveries.push({ id: newId(), ...audit(I, addDays(today, -14), '16:00'), orderId: o40.id, date: addDays(today, -14), lines: [{ lineId: l40.id, quantity: 30, lotId: null }] });
  pay(mame.id, o40.id, addDays(today, -14), '16:00', 4500, cash.id, I);

  // Commande en retard : 10 Goliath d'un mois pour Fatou.
  const o41 = order(fatou.id, addDays(today, -1), 'RESERVED', A, addDays(today, -6));
  line(o41.id, gol.id, 'BIRD', b1m.id, 10, 5000, 'LOT', lot19.id);
  pay(fatou.id, o41.id, today, '11:20', 10000, cash.id, M);
  log(M, today, '11:20', 'Payment', o41.id, 'a reçu 10 000 F de Fatou Ndiaye', `/ventes/commandes/${o41.id}`);

  // Réservation sur une éclosion à venir.
  const o42 = order(cheikh.id, addDays(b12.loadedOn, b12.params.hatchStartDay + 1), 'RESERVED', M, addDays(today, -3));
  line(o42.id, gol.id, 'BIRD', b1j.id, 6, 2000, 'BATCH', b12.id);
  pay(cheikh.id, o42.id, addDays(today, -3), '18:40', 3000, wave.id, A, 'WV-7Q2K9');

  // Vente rapide d'hier.
  const o43 = order(mame.id, addDays(today, -1), 'DELIVERED', A, addDays(today, -1), true);
  const l43 = line(o43.id, gol.id, 'TABLE_EGG', null, 10, 150, 'EGGS', null);
  db.deliveries.push({ id: newId(), ...audit(A, addDays(today, -1), '17:05'), orderId: o43.id, date: addDays(today, -1), lines: [{ lineId: l43.id, quantity: 10, lotId: null }] });
  pay(mame.id, o43.id, addDays(today, -1), '17:05', 1500, om.id, A, 'OM-55821');
  db.seq['order'] = orderNo;

  // Argent : dépenses mensuelles et ponctuelles.
  const month = today.slice(0, 7);
  const rec = (label: string, category: string, amountMinor: number, dayOfMonth: number) => {
    const r = { id: newId(), ...audit(M, start), label, category, amountMinor, dayOfMonth, active: true };
    db.recurring.push(r);
    return r;
  };
  const feed = rec('Aliment du mois', 'FEED', 45000, 1);
  const elec = rec('Électricité', 'ELECTRICITY', 15000, 5);
  rec('Suivi vétérinaire', 'VET', 10000, 25);
  const expense = (d: LocalDate, category: string, amount: number, description: string, by: string, status: Db['expenses'][number]['status'], recurringId: string | null = null, paidBy: string | null = by) =>
    db.expenses.push({ id: newId(), ...audit(by, d, '12:00'), date: d, category, amountMinor: amount, description, supplierName: null, paidBy, status, recurringId, allocationKind: 'GENERAL', allocationRef: null, stockItemId: null });
  expense(`${month}-01`, 'FEED', 45000, 'Aliment du mois', M, 'CONFIRMED', feed.id);
  expense(`${month}-05` <= today ? `${month}-05` : today, 'ELECTRICITY', 15000, 'Électricité', M, 'PENDING_CONFIRMATION', elec.id, null);
  expense(addDays(today, -4), 'VACCINES', 6000, 'Vaccins Gumboro', A, 'CONFIRMED');
  expense(addDays(today, -35), 'FEED', 45000, 'Aliment du mois', M, 'CONFIRMED', feed.id);

  // Stocks — un seul ouvert a la fois, les autres en reserve (FIFO).
  const addItem = (
    name: string, kind: Db['stockItems'][number]['kind'], unit: Db['stockItems'][number]['unit'],
    pendingCount: number, closedCount: number, daysAgo: number, hasOpen = true,
  ) => {
    const it = { id: newId(), ...audit(M, start), name, kind, unit };
    db.stockItems.push(it);
    // unites deja fermees (les plus anciennes)
    for (let i = 0; i < closedCount; i++) {
      const addedOn = addDays(today, -(daysAgo + closedCount - i));
      const closedOn = addDays(today, -(closedCount - i));
      db.stockUnits.push({ id: newId(), ...audit(M, addedOn), itemId: it.id, addedOn, startedOn: addedOn, closedOn, qty: null, remainingQty: null });
    }
    // 1 unite ouverte
    if (hasOpen) {
      const addedOn = addDays(today, -daysAgo);
      db.stockUnits.push({ id: newId(), ...audit(M, addedOn), itemId: it.id, addedOn, startedOn: addedOn, closedOn: null, qty: null, remainingQty: null });
    }
    // unites en reserve (ajoutees mais pas encore ouvertes)
    for (let i = 0; i < pendingCount; i++) {
      const addedOn = addDays(today, -(daysAgo - 1 - i));
      db.stockUnits.push({ id: newId(), ...audit(M, addedOn), itemId: it.id, addedOn, startedOn: null, closedOn: null, qty: null, remainingQty: null });
    }
  };
  addItem('Aliment demarrage (sac 50 kg)', 'FEED', 'BAG', 1, 3, 18);
  addItem('Aliment ponte (sac 50 kg)', 'FEED', 'BAG', 4, 0, 14);
  addItem('Vaccin Newcastle', 'VACCINE', 'DOSE', 2, 2, 28);
  addItem('Vitamines', 'VITAMIN', 'UNIT', 0, 0, 10, true);

  // Santé : un épisode clos.
  const ep = { id: newId(), ...audit(I, addDays(today, -11)), targetKind: 'LOT' as const, targetRef: lot21.id, startedOn: addDays(today, -11), endedOn: addDays(today, -6), symptoms: ['Diarrhée', 'Abattement'], suspicion: 'Coccidiose', diagnosis: null, note: null };
  db.episodes.push(ep);
  db.treatments.push({ id: newId(), ...audit(I, addDays(today, -11)), episodeId: ep.id, date: addDays(today, -11), productName: 'Anticoccidien', dose: 'Selon notice, dans l’eau de boisson', adviceSource: 'VETERINARIAN', durationDays: 5, withdrawalDays: 7 });

  // Retournements du jour (couveuse manuelle).
  db.turnings.push({ id: newId(), ...audit(A, today, '08:01'), incubatorId: c2.id, date: today, time: '08:00' });
  db.turnings.push({ id: newId(), ...audit(I, today, '13:02'), incubatorId: c2.id, date: today, time: '13:00' });
  log(A, today, '08:01', 'TurningCheck', c2.id, 'a retourné les œufs (Couveuse 2)', '/couveuses');
  log(I, today, '13:02', 'TurningCheck', c2.id, 'a retourné les œufs (Couveuse 2)', '/couveuses');

  void lot20;
  return db;
}
