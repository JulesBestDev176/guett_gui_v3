import {
  adjustLotInput, animalEventInput, animalInput, assignInput, breedInput, candlingInput, closeBatchInput, deathInput,
  eggCollectionInput, eggExitInput, groupInput, hatchInput, housingInput, incubatorInput, loadBatchInput, moveLotInput,
  promoteInput, removalInput, splitLotInput, transferInput, turningInput, weighingInput,
  type EggStockSummary, type LayingDay, type LoadProposal,
} from '@guettgui/contracts';
import {
  addDays, batchCalendar, checkCandling, checkLoad, diffDays, eggAge, eggFreshness, eggLotCode, fertilityOf,
  inbreedingRisk, isValidForIncubation, lotPeriodFor, placesFreedByCandling, proposeFifo, type LocalDate,
} from '@guettgui/domain';
import { newId, type DbBatch, type DbCollection, type DbRearingLot } from './db';
import { ApiProblem, notFound, versionCheck, type Ctx, type MockServer } from './server';

const by = <T extends { id: string }>(list: T[], id: string | undefined, what: string): T => list.find((x) => x.id === id) ?? notFound(what);

export function registerOps(s: MockServer): void {
  const r = s.router;

  // ---------------- Races ----------------
  r.get('/breeds', (ctx) => ctx.db.breeds.map((b) => ctx.v.breed(b)));
  r.post('/breeds', (ctx) => {
    const i = ctx.parse(breedInput);
    const base = i.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3);
    if (!i.shortCode && !base) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Le nom doit contenir au moins une lettre ou un chiffre');
    let shortCode = i.shortCode;
    if (!shortCode) {
      const highest = ctx.db.breeds.reduce((max, breed) => {
        const suffix = breed.shortCode === base ? '1' : breed.shortCode.startsWith(base) ? breed.shortCode.slice(base.length) : '';
        return /^\d+$/.test(suffix) ? Math.max(max, Number(suffix)) : max;
      }, 0);
      const sequence = Math.max(ctx.seq(`breed-short-code:${base}`), highest + 1);
      shortCode = sequence === 1 ? base : `${base}${sequence}`;
    }
    if (ctx.db.breeds.some((b) => b.shortCode === shortCode)) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce code est déjà utilisé');
    const b = { id: newId(), ...ctx.stamp(), name: i.name, shortCode, params: { ...i.params }, notes: i.notes ?? null, active: true };
    ctx.db.breeds.push(b);
    ctx.log('Breed', b.id, `a créé la race ${b.name}`, '/parametres/races');
    return ctx.v.breed(b);
  }, 'admin');
  r.patch('/breeds/:id', (ctx) => {
    const b = by(ctx.db.breeds, ctx.params['id'], 'Race');
    versionCheck(ctx, b);
    const i = ctx.parse(breedInput.partial());
    const changes = Object.entries(i).filter(([, v]) => v !== undefined).map(([k, v]) => ({ field: k, before: (b as unknown as Record<string, unknown>)[k], after: v }));
    Object.assign(b, { ...i, params: i.params ? { ...b.params, ...i.params } : b.params });
    ctx.touch(b);
    ctx.log('Breed', b.id, `a modifié la race ${b.name}`, '/parametres/races', 'UPDATE', null, changes);
    return ctx.v.breed(b);
  }, 'admin');

  // ---------------- Reproducteurs ----------------
  r.get('/groups', (ctx) => ctx.db.groups.filter((g) => g.status !== 'CLOSED').map((g) => ctx.v.group(g)));
  r.get('/groups/:id', (ctx) => ctx.v.group(by(ctx.db.groups, ctx.params['id'], 'Groupe')));
  r.post('/groups', (ctx) => {
    const i = ctx.parse(groupInput);
    let code = i.code;
    if (!code) {
      const highest = ctx.db.groups.reduce((max, group) => {
        const match = /^G(\d+)$/u.exec(group.code);
        return match?.[1] ? Math.max(max, Number(match[1])) : max;
      }, 0);
      const sequence = Math.max(ctx.seq('breeding-group-code'), highest + 1);
      code = `G${sequence}`;
    }
    if (ctx.db.groups.some((group) => group.code === code)) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce code est déjà utilisé');
    const g = { id: newId(), ...ctx.stamp(), code, name: i.name, breedId: i.breedId, status: 'ACTIVE' as const };
    ctx.db.groups.push(g);
    ctx.log('BreedingGroup', g.id, `a créé ${g.name}`, `/groupes/${g.id}`);
    return ctx.v.group(g);
  });
  r.post('/groups/:id/assign', (ctx) => {
    const g = by(ctx.db.groups, ctx.params['id'], 'Groupe');
    const i = ctx.parse(assignInput);
    const a = by(ctx.db.animals, i.animalId, 'Animal');
    if (a.breedId !== g.breedId) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Cet animal n’est pas de la race du groupe');
    if (a.sex === 'MALE' && !i.confirmInbreeding) {
      const females = ctx.v.groupMembers(g.id).filter((m) => m.animal.sex === 'FEMALE').map((m) => ctx.v.animal(m.animal));
      const risky = inbreedingRisk(a.tag, new Map(females.map((f) => [f.tag, f.probableSires])));
      if (risky.length > 0) throw new ApiProblem(409, 'INBREEDING_RISK', 'Risque de consanguinité avec une poule du groupe');
    }
    for (const x of ctx.db.assignments.filter((y) => y.animalId === a.id && y.to === null)) x.to = addDays(i.from, -1);
    ctx.db.assignments.push({ id: newId(), ...ctx.stamp(), animalId: a.id, groupId: g.id, from: i.from, to: null });
    if (a.status === 'GROWING') a.status = 'ACTIVE_BREEDER';
    ctx.touch(a);
    ctx.log('BreedingGroup', g.id, `a mis ${a.tag} dans ${g.name}`, `/groupes/${g.id}`, 'ACTION');
    return ctx.v.group(g);
  });
  r.post('/groups/:id/remove/:animalId', (ctx) => {
    const g = by(ctx.db.groups, ctx.params['id'], 'Groupe');
    const asg = ctx.db.assignments.find((x) => x.groupId === g.id && x.animalId === ctx.params['animalId'] && x.to === null) ?? notFound('Affectation');
    asg.to = ctx.today;
    ctx.log('BreedingGroup', g.id, `a retiré un animal de ${g.name}`, `/groupes/${g.id}`, 'ACTION');
    return ctx.v.group(g);
  });

  r.get('/animals', (ctx) => {
    const status = ctx.req.query.get('status');
    return ctx.db.animals.filter((a) => (status === 'out' ? ['SOLD', 'DEAD', 'CULLED'].includes(a.status) : !['SOLD', 'DEAD', 'CULLED'].includes(a.status))).map((a) => ctx.v.animal(a));
  });
  r.get('/animals/:id', (ctx) => ctx.v.animal(by(ctx.db.animals, ctx.params['id'], 'Animal')));
  r.post('/animals', (ctx) => {
    const i = ctx.parse(animalInput);
    const prefix = i.sex === 'MALE' ? 'M' : 'F';
    const tag = i.tag || `${prefix}-${String(ctx.seq(`animal:${prefix}`) + ctx.db.animals.filter((a) => a.sex === i.sex).length).padStart(3, '0')}`;
    if (ctx.db.animals.some((a) => a.tag === tag)) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce numéro existe déjà');
    const a = { id: newId(), ...ctx.stamp(), tag, sex: i.sex, breedId: i.breedId, status: 'GROWING' as const, origin: i.origin, generation: i.origin === 'BORN_ON_FARM' ? 1 : 0, hatchedOn: i.hatchedOn ?? null, acquiredOn: i.acquiredOn ?? null, supplierName: i.supplierName ?? null, lotId: null, notes: i.notes ?? null };
    ctx.db.animals.push(a);
    if (i.groupId) {
      ctx.db.assignments.push({ id: newId(), ...ctx.stamp(), animalId: a.id, groupId: i.groupId, from: i.acquiredOn ?? ctx.today, to: null });
      a.status = 'ACTIVE_BREEDER' as never;
    }
    if (i.priceMinor && i.origin === 'PURCHASED') {
      ctx.db.expenses.push({ id: newId(), ...ctx.stamp(), date: i.acquiredOn ?? ctx.today, category: 'BREEDERS', amountMinor: i.priceMinor, description: `Achat ${tag}`, supplierName: i.supplierName ?? null, paidBy: ctx.userId, status: 'CONFIRMED', recurringId: null, allocationKind: 'BREED', allocationRef: i.breedId, stockItemId: null });
    }
    ctx.log('Animal', a.id, `a ajouté ${tag}`, `/animaux/${a.id}`);
    return ctx.v.animal(a);
  });
  r.post('/animals/:id/events', (ctx) => {
    const a = by(ctx.db.animals, ctx.params['id'], 'Animal');
    const i = ctx.parse(animalEventInput);
    const status = i.type === 'DEATH' ? 'DEAD' : i.type;
    const before = a.status;
    a.status = status as typeof a.status;
    if (['DEAD', 'SOLD', 'CULLED'].includes(status)) for (const x of ctx.db.assignments.filter((y) => y.animalId === a.id && y.to === null)) x.to = i.date;
    ctx.touch(a);
    ctx.log('Animal', a.id, `a changé l’état de ${a.tag}`, `/animaux/${a.id}`, 'UPDATE', i.reason ?? null, [{ field: 'status', before, after: status }]);
    return ctx.v.animal(a);
  });

  // ---------------- Œufs ----------------
  r.get('/egg-collections', (ctx) => {
    const date = ctx.req.query.get('date');
    const inStock = ctx.req.query.get('inStock');
    let list = ctx.db.collections;
    if (date) list = list.filter((c) => c.date === date);
    if (inStock) list = ctx.v.inStock();
    return list.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 200).map((c) => ctx.v.collection(c));
  });
  r.post('/egg-collections', (ctx) => {
    const i = ctx.parse(eggCollectionInput);
    if (i.date > ctx.today) throw new ApiProblem(422, 'VALIDATION_FAILED', 'La date ne peut pas être dans le futur');
    if (i.damaged > i.collected) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Plus d’abîmés que d’œufs ramassés');
    const g = by(ctx.db.groups, i.groupId, 'Groupe');
    const existing = ctx.db.collections.find((c) => c.groupId === g.id && c.date === i.date);
    if (existing) {
      // R-P-1 : une seule saisie par groupe et par jour ; on la corrige.
      const used = existing.collected - existing.damaged - ctx.v.available(existing);
      if (i.collected - i.damaged < used) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `${used} œufs de cette collecte sont déjà utilisés`);
      const changes = [{ field: 'collected', before: existing.collected, after: i.collected }, { field: 'damaged', before: existing.damaged, after: i.damaged }];
      existing.collected = i.collected;
      existing.damaged = i.damaged;
      ctx.touch(existing);
      ctx.log('EggCollection', existing.id, `a corrigé la ponte du groupe ${g.code}`, '/oeufs', 'UPDATE', null, changes);
      return ctx.v.collection(existing);
    }
    const settings = ctx.db.farm.settings;
    const breed = by(ctx.db.breeds, g.breedId, 'Race');
    const open = ctx.db.eggLots.filter((l) => l.breedId === g.breedId).sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0];
    const { period, isNew } = lotPeriodFor(i.date, settings.eggLotDays, open ? { startDate: open.startDate, endDate: open.endDate, lotDays: open.lotDays } : null);
    let lotId = open?.id;
    if (isNew || !open || i.date < open.startDate) {
      const seq = ctx.seq(`eggLot:${g.breedId}`);
      const lot = { id: newId(), ...ctx.stamp(), code: eggLotCode(breed.shortCode, Number(i.date.slice(0, 4)), seq), breedId: g.breedId, groupId: null, startDate: period.startDate, endDate: period.endDate, lotDays: period.lotDays };
      ctx.db.eggLots.push(lot);
      lotId = lot.id;
    }
    const c: DbCollection = { id: newId(), ...ctx.stamp(), date: i.date, groupId: g.id, breedId: g.breedId, collected: i.collected, damaged: i.damaged, fertility: fertilityOf(ctx.v.activeMales(g.id, i.date)), lotId: lotId!, notes: i.notes ?? null };
    ctx.db.collections.push(c);
    ctx.log('EggCollection', c.id, `a saisi la ponte du groupe ${g.code} (${i.collected} œufs)`, '/oeufs');
    return ctx.v.collection(c);
  });
  r.get('/eggs/stock', (ctx): EggStockSummary => {
    const st = ctx.v.inStock();
    const s = ctx.db.farm.settings;
    const sumOf = (f: (c: DbCollection) => boolean) => st.filter(f).reduce((a, c) => a + ctx.v.available(c), 0);
    const hatchable = (c: DbCollection) => isValidForIncubation(c.date, ctx.today, c.fertility, s);
    return {
      total: sumOf(() => true), hatchable: sumOf(hatchable), table: sumOf((c) => !hatchable(c)),
      soon: sumOf((c) => hatchable(c) && eggFreshness(eggAge(c.date, ctx.today), s) === 'SOON'),
      expired: sumOf((c) => c.fertility === 'FERTILE_EXPECTED' && !hatchable(c)),
      byBreed: ctx.db.breeds.map((b) => ({ breedId: b.id, hatchable: sumOf((c) => c.breedId === b.id && hatchable(c)), table: sumOf((c) => c.breedId === b.id && !hatchable(c)) })),
    };
  });
  r.get('/eggs/laying', (ctx): LayingDay[] => {
    const days = Number(ctx.req.query.get('days') ?? 14);
    const out: LayingDay[] = [];
    for (let k = days - 1; k >= 0; k--) {
      const d = addDays(ctx.today, -k);
      for (const b of ctx.db.breeds) out.push({ date: d, breedId: b.id, collected: ctx.db.collections.filter((c) => c.date === d && c.breedId === b.id).reduce((a, c) => a + c.collected, 0) });
    }
    return out;
  });
  r.get('/egg-lots', (ctx) => ctx.db.eggLots.slice().sort((a, b) => (a.startDate < b.startDate ? 1 : -1)).map((l) => ctx.v.eggLot(l)));
  r.get('/egg-lots/:id', (ctx) => {
    const l = by(ctx.db.eggLots, ctx.params['id'], 'Lot d’œufs');
    return { ...ctx.v.eggLot(l), collections: ctx.db.collections.filter((c) => c.lotId === l.id).map((c) => ctx.v.collection(c)), movements: ctx.db.eggMovements.filter((m) => ctx.db.collections.some((c) => c.id === m.collectionId && c.lotId === l.id)).map((m) => ({ id: m.id, date: m.date, type: m.type, quantity: m.quantity, by: ctx.v.actor(m.createdBy) })) };
  });
  r.post('/egg-exits', (ctx) => {
    const i = ctx.parse(eggExitInput);
    for (const it of i.items) {
      const c = by(ctx.db.collections, it.collectionId, 'Collecte');
      if (ctx.v.available(c) < it.quantity) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', 'Plus assez d’œufs dans cette collecte');
      ctx.db.eggMovements.push({ id: newId(), ...ctx.stamp(), collectionId: c.id, date: i.date, type: i.type, quantity: it.quantity, refId: null, reason: i.reason ?? null });
    }
    const n = i.items.reduce((a, x) => a + x.quantity, 0);
    ctx.log('EggStockMovement', i.items[0]!.collectionId, `a sorti ${n} œufs du stock`, '/oeufs', 'ACTION', i.reason ?? null);
    return { ok: true };
  });

  // ---------------- Couveuses ----------------
  r.get('/incubators', (ctx) => ctx.db.incubators.filter((i) => i.status !== 'OUT_OF_SERVICE').map((i) => ctx.v.incubator(i)));
  r.get('/incubators/:id', (ctx) => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    return { ...ctx.v.incubator(inc), batches: ctx.db.batches.filter((b) => b.incubatorId === inc.id).sort((a, b) => b.number - a.number).map((b) => ctx.v.batch(b)) };
  });
  r.post('/incubators', (ctx) => {
    const i = ctx.parse(incubatorInput);
    const inc = { id: newId(), ...ctx.stamp(), name: i.name, type: i.type, capacity: i.capacity, turnsPerDay: i.type === 'MANUAL' ? i.turnsPerDay : 0, status: 'ACTIVE' as const };
    ctx.db.incubators.push(inc);
    ctx.log('Incubator', inc.id, `a ajouté ${inc.name}`, `/couveuses/${inc.id}`);
    return ctx.v.incubator(inc);
  }, 'admin');
  r.patch('/incubators/:id', (ctx) => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    versionCheck(ctx, inc);
    const i = ctx.parse(incubatorInput.partial().extend({}));
    const occupied = ctx.v.incubator(inc).occupied;
    if (i.capacity !== undefined && i.capacity < occupied) throw new ApiProblem(409, 'CAPACITY_EXCEEDED', `Il y a déjà ${occupied} œufs dedans`);
    Object.assign(inc, i);
    ctx.touch(inc);
    ctx.log('Incubator', inc.id, `a modifié ${inc.name}`, `/couveuses/${inc.id}`, 'UPDATE');
    return ctx.v.incubator(inc);
  }, 'admin');
  r.post('/incubators/:id/status', (ctx) => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    const status = (ctx.req.body as { status: typeof inc.status }).status;
    if (status !== 'ACTIVE' && ctx.v.incubator(inc).occupied > 0) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Videz la couveuse avant de la mettre hors service');
    inc.status = status;
    ctx.touch(inc);
    ctx.log('Incubator', inc.id, `a passé ${inc.name} en ${status === 'ACTIVE' ? 'service' : 'maintenance'}`, `/couveuses/${inc.id}`, 'UPDATE');
    return ctx.v.incubator(inc);
  }, 'admin');
  r.post('/incubators/:id/turnings', (ctx) => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    const i = ctx.parse(turningInput);
    if (!ctx.db.turnings.some((t) => t.incubatorId === inc.id && t.date === i.date && t.time === i.time)) {
      ctx.db.turnings.push({ id: newId(), ...ctx.stamp(), incubatorId: inc.id, date: i.date, time: i.time });
      ctx.log('TurningCheck', inc.id, `a retourné les œufs (${inc.name})`, '/couveuses', 'ACTION');
    }
    return ctx.v.incubator(inc);
  });
  r.get('/incubators/:id/load-proposal', (ctx): LoadProposal => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    const breedId = ctx.req.query.get('breedId') ?? ctx.db.breeds[0]?.id ?? '';
    const breed = by(ctx.db.breeds, breedId, 'Race');
    const free = ctx.v.incubator(inc).free;
    const s = ctx.db.farm.settings;
    const stock = ctx.db.collections.filter((c) => c.breedId === breedId && c.fertility === 'FERTILE_EXPECTED' && ctx.v.available(c) > 0 && c.date <= ctx.today);
    const valid = stock.filter((c) => isValidForIncubation(c.date, ctx.today, c.fertility, s));
    const { allocations } = proposeFifo(valid.map((c) => ({ id: c.id, collectedOn: c.date, available: ctx.v.available(c), fertility: c.fertility })), Math.min(free, valid.reduce((a, c) => a + ctx.v.available(c), 0)), ctx.today, () => true);
    const cal = batchCalendar(ctx.today, breed.params);
    return {
      breedId, free,
      rows: valid.sort((a, b) => (a.date < b.date ? -1 : 1)).map((c) => ({ collectionId: c.id, date: c.date, available: ctx.v.available(c), ageDays: eggAge(c.date, ctx.today), freshness: eggFreshness(eggAge(c.date, ctx.today), s), proposed: allocations.find((x) => x.collectionId === c.id)?.quantity ?? 0, lotCode: ctx.db.eggLots.find((l) => l.id === c.lotId)?.code ?? '—' })),
      tooOld: stock.filter((c) => !isValidForIncubation(c.date, ctx.today, c.fertility, s) && eggAge(c.date, ctx.today) <= s.tableEggMaxAgeDays).map((c) => ({ date: c.date, available: ctx.v.available(c) })),
      calendarIfToday: { loadedOn: cal.loadedOn, candlingOn: cal.candlingOn, hatchStartOn: cal.hatchStartOn, transferOn: cal.transferOn, closeOn: cal.closeOn },
    };
  });
  r.post('/incubators/:id/batches', (ctx) => {
    const inc = by(ctx.db.incubators, ctx.params['id'], 'Couveuse');
    const i = ctx.parse(loadBatchInput);
    const breed = by(ctx.db.breeds, i.breedId, 'Race');
    const qty = i.sources.reduce((a, x) => a + x.quantity, 0);
    const refusal = checkLoad({ capacity: inc.capacity, occupied: ctx.v.incubator(inc).occupied, quantity: qty, incubatorActive: inc.status === 'ACTIVE', adminOverride: ctx.role === 'ADMIN' && !!i.overrideReason });
    if (refusal === 'CAPACITY_EXCEEDED') throw new ApiProblem(409, 'CAPACITY_EXCEEDED', `Il ne reste que ${ctx.v.incubator(inc).free} places`);
    if (refusal) throw new ApiProblem(409, 'VALIDATION_FAILED', 'Couveuse indisponible');
    const b: DbBatch = { id: newId(), ...ctx.stamp(), number: ctx.seq('batch'), incubatorId: inc.id, breedId: breed.id, loadedOn: i.date, params: { ...breed.params }, status: 'INCUBATING', closedOn: null, overrideReason: i.overrideReason ?? null };
    ctx.db.batches.push(b);
    for (const src of i.sources) {
      const c = by(ctx.db.collections, src.collectionId, 'Collecte');
      if (c.breedId !== breed.id) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Œufs d’une autre race');
      if (!isValidForIncubation(c.date, i.date, c.fertility, ctx.db.farm.settings)) throw new ApiProblem(409, 'EGG_EXPIRED', `Les œufs du ${c.date} ne peuvent plus être couvés`);
      // Écriture conditionnelle : on refuse si le stock a bougé entre-temps.
      if (ctx.v.available(c) < src.quantity) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', 'Quelqu’un a déjà utilisé ces œufs');
      ctx.db.eggMovements.push({ id: newId(), ...ctx.stamp(), collectionId: c.id, date: i.date, type: 'INCUBATION', quantity: src.quantity, refId: b.id, reason: null });
      ctx.db.batchSources.push({ id: newId(), batchId: b.id, collectionId: c.id, quantity: src.quantity, ageDays: diffDays(i.date, c.date) });
    }
    ctx.log('IncubationBatch', b.id, `a chargé ${qty} œufs dans ${inc.name}`, `/chargements/${b.id}`, 'CREATE', i.overrideReason ?? null);
    return ctx.v.batch(b);
  });

  // ---------------- Chargements ----------------
  r.get('/batches', (ctx) => {
    const open = ctx.req.query.get('open');
    return ctx.db.batches.filter((b) => !open || (b.status !== 'CLOSED' && b.status !== 'CANCELLED')).sort((a, b) => b.number - a.number).map((b) => ctx.v.batch(b));
  });
  r.get('/batches/:id', (ctx) => ctx.v.batch(by(ctx.db.batches, ctx.params['id'], 'Chargement')));
  const openBatch = (ctx: Ctx) => {
    const b = by(ctx.db.batches, ctx.params['id'], 'Chargement');
    if (b.status === 'CLOSED' || b.status === 'CANCELLED') throw new ApiProblem(409, 'BATCH_CLOSED', 'Ce chargement est clôturé');
    return b;
  };
  r.post('/batches/:id/candlings', (ctx) => {
    const b = openBatch(ctx);
    const i = ctx.parse(candlingInput);
    const present = ctx.v.batchCounts(b).present;
    const err = checkCandling(i, present);
    if (err) throw new ApiProblem(422, 'VALIDATION_FAILED', err === 'SUM_MISMATCH' ? 'Le total ne correspond pas' : `Il n’y a que ${present} œufs`);
    const c = { id: newId(), ...ctx.stamp(), batchId: b.id, ...i };
    ctx.db.candlings.push(c);
    const day = diffDays(i.date, b.loadedOn);
    if (i.clear) ctx.db.removals.push({ id: newId(), ...ctx.stamp(), batchId: b.id, date: i.date, day, quantity: i.clear, reason: 'INFERTILE', note: null, atClose: false });
    if (i.dead) ctx.db.removals.push({ id: newId(), ...ctx.stamp(), batchId: b.id, date: i.date, day, quantity: i.dead, reason: 'EARLY_DEATH', note: null, atClose: false });
    ctx.log('Candling', b.id, `a miré le n° ${b.number} : ${i.fertile} fécondés sur ${i.examined}`, `/chargements/${b.id}`);
    return { ...ctx.v.batch(b), freed: placesFreedByCandling(i) };
  });
  r.post('/batches/:id/removals', (ctx) => {
    const b = openBatch(ctx);
    const i = ctx.parse(removalInput);
    if (ctx.v.batchCounts(b).present < i.quantity) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', 'Pas autant d’œufs dans ce chargement');
    ctx.db.removals.push({ id: newId(), ...ctx.stamp(), batchId: b.id, date: i.date, day: diffDays(i.date, b.loadedOn), quantity: i.quantity, reason: i.reason, note: null, atClose: false });
    ctx.log('IncubationRemoval', b.id, `a retiré ${i.quantity} œufs du n° ${b.number}`, `/chargements/${b.id}`, 'ACTION');
    return ctx.v.batch(b);
  });
  r.post('/batches/:id/hatches', (ctx) => {
    const b = openBatch(ctx);
    const i = ctx.parse(hatchInput);
    const total = i.alive + i.weak + i.deadAtHatch;
    if (total === 0) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Indiquez au moins un poussin');
    if (ctx.v.batchCounts(b).present < total) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', 'Plus d’éclosions que d’œufs présents');
    ctx.db.hatches.push({ id: newId(), ...ctx.stamp(), batchId: b.id, ...i });
    b.status = 'HATCHING';
    ctx.touch(b);
    ctx.log('Hatch', b.id, `a noté ${i.alive + i.weak} éclosions (n° ${b.number})`, `/chargements/${b.id}`);
    return ctx.v.batch(b);
  });
  r.post('/batches/:id/close', (ctx) => {
    const b = openBatch(ctx);
    const i = ctx.parse(closeBatchInput);
    const k = ctx.v.batchCounts(b);
    const assigned = i.breakdown.reduce((a, x) => a + x.quantity, 0);
    if (assigned !== k.present) throw new ApiProblem(422, 'VALIDATION_FAILED', `Répartissez les ${k.present} œufs restants`);
    if (k.ready > 0) throw new ApiProblem(409, 'VALIDATION_FAILED', `Sortez d’abord les ${k.ready} poussins`);
    if (i.date < batchCalendar(b.loadedOn, b.params).closeOn && !i.earlyReason) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Indiquez pourquoi vous clôturez plus tôt');
    for (const x of i.breakdown) ctx.db.removals.push({ id: newId(), ...ctx.stamp(), batchId: b.id, date: i.date, day: diffDays(i.date, b.loadedOn), quantity: x.quantity, reason: x.reason, note: null, atClose: true });
    b.status = 'CLOSED';
    b.closedOn = i.date;
    ctx.touch(b);
    ctx.log('IncubationBatch', b.id, `a clôturé le n° ${b.number}`, `/chargements/${b.id}/bilan`, 'ACTION', i.earlyReason ?? null);
    return ctx.v.batch(b);
  });
  r.post('/transfers', (ctx) => {
    const i = ctx.parse(transferInput);
    const qty = i.sources.reduce((a, x) => a + x.quantity, 0);
    const breeds = new Set<string>();
    for (const src of i.sources) {
      const b = by(ctx.db.batches, src.batchId, 'Chargement');
      breeds.add(b.breedId);
      if (ctx.v.batchCounts(b).ready < src.quantity) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Il ne reste que ${ctx.v.batchCounts(b).ready} poussins à sortir`);
    }
    if (breeds.size > 1) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Un lot ne mélange pas les races');
    const breedId = [...breeds][0]!;
    let lot: DbRearingLot;
    if (i.target.kind === 'NEW') {
      const housing = by(ctx.db.housings, i.target.housingId, 'Bâtiment');
      if (ctx.v.housing(housing).free < qty) throw new ApiProblem(409, 'CAPACITY_EXCEEDED', `${housing.name} n’a que ${ctx.v.housing(housing).free} places`);
      const breed = by(ctx.db.breeds, breedId, 'Race');
      // R-L-3 : date d'éclosion la plus ancienne de toutes les origines.
      const ids = new Set(i.sources.map((s) => s.batchId));
      const hatchedOn = ctx.db.hatches.filter((h) => ids.has(h.batchId)).map((h) => h.date).sort()[0] ?? i.date;
      lot = { id: newId(), ...ctx.stamp(), code: `P-${breed.shortCode}-${i.date.slice(0, 4)}-${String(ctx.seq(`rearingLot:${breedId}`)).padStart(3, '0')}`, breedId, hatchedOn, housingId: housing.id, sex: 'MIXED', goal: 'MIXED', status: 'ACTIVE', parentId: null };
      ctx.db.rearingLots.push(lot);
    } else {
      lot = by(ctx.db.rearingLots, i.target.lotId, 'Lot');
      if (lot.breedId !== breedId) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Ce lot est d’une autre race');
      if (lot.status !== 'ACTIVE') throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce lot est terminé');
      // R-L-2 : un lot ne reçoit que des sorties du même jour ; sinon, nouveau lot.
      if (!ctx.db.lotEvents.some((e) => e.lotId === lot.id && e.type === 'TRANSFER_IN' && e.date === i.date)) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Ce lot n’a pas été formé ce jour-là : créez un nouveau lot');
      if (lot.housingId) { const h = by(ctx.db.housings, lot.housingId, 'Bâtiment'); if (ctx.v.housing(h).free < qty) throw new ApiProblem(409, 'CAPACITY_EXCEEDED', `${h.name} n’a que ${ctx.v.housing(h).free} places`); }
      const earliest = ctx.db.hatches.filter((h) => i.sources.some((s) => s.batchId === h.batchId)).map((h) => h.date).sort()[0];
      if (earliest && earliest < lot.hatchedOn) lot.hatchedOn = earliest;
    }
    for (const src of i.sources) ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, date: i.date, type: 'TRANSFER_IN', quantity: src.quantity, detail: null, batchId: src.batchId });
    if (i.vaccinate && !i.vaccineName?.trim()) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Indiquez le vaccin fait');
    if (i.vaccinate) {
      const name = i.vaccineName!.trim();
      ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, date: i.date, type: 'VACCINATION', quantity: qty, detail: name, batchId: null });
      ctx.db.vaccinations.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, vaccine: name, dueOn: i.date, doneOn: i.date, doneBy: ctx.userId });
    }
    // Vaccins suivants : plan de l'élevage (paramètre), seulement les étapes à venir.
    for (const step of ctx.db.farm.settings.vaccinationPlan ?? []) {
      const dueOn = addDays(lot.hatchedOn, step.ageDays);
      if (dueOn > i.date && !ctx.db.vaccinations.some((x) => x.lotId === lot.id && x.vaccine === step.vaccine)) {
        ctx.db.vaccinations.push({ id: newId(), ...ctx.stamp(), lotId: lot.id, vaccine: step.vaccine, dueOn, doneOn: null, doneBy: null });
      }
    }
    ctx.log('RearingLot', lot.id, `a sorti ${qty} poussins vers ${lot.code}`, `/lots/${lot.id}`, 'ACTION');
    return ctx.v.rearingLot(lot);
  });

  // ---------------- Lots et bâtiments ----------------
  r.get('/housings', (ctx) => ctx.db.housings.map((h) => ctx.v.housing(h)));
  r.post('/housings', (ctx) => {
    const i = ctx.parse(housingInput);
    const h = { id: newId(), ...ctx.stamp(), ...i };
    ctx.db.housings.push(h);
    ctx.log('Housing', h.id, `a ajouté ${h.name}`, '/parametres/batiments');
    return ctx.v.housing(h);
  }, 'admin');
  r.get('/rearing-lots', (ctx) => {
    const closed = ctx.req.query.get('closed');
    return ctx.db.rearingLots.filter((l) => (closed ? l.status === 'CLOSED' : l.status === 'ACTIVE')).map((l) => ctx.v.rearingLot(l)).sort((a, b) => a.ageDays - b.ageDays);
  });
  r.get('/rearing-lots/:id', (ctx) => ctx.v.rearingLot(by(ctx.db.rearingLots, ctx.params['id'], 'Lot')));
  const lotOf = (ctx: Ctx) => {
    const l = by(ctx.db.rearingLots, ctx.params['id'], 'Lot');
    if (l.status !== 'ACTIVE') throw new ApiProblem(409, 'VALIDATION_FAILED', 'Ce lot est terminé');
    return l;
  };
  const decrement = (ctx: Ctx, l: DbRearingLot, q: number, date: LocalDate, type: 'DEATH' | 'CULL' | 'SALE' | 'SPLIT_OUT' | 'PROMOTION', detail: string | null) => {
    const k = ctx.v.lotCounts(l);
    if (k.current < q) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Il n’y a que ${k.current} sujets dans ce lot`);
    ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: l.id, date, type, quantity: q, detail, batchId: null });
    if (k.current - q === 0) l.status = 'CLOSED';
  };
  r.post('/rearing-lots/:id/deaths', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(deathInput);
    decrement(ctx, l, i.quantity, i.date, 'DEATH', i.cause ?? null);
    ctx.log('RearingLot', l.id, `a noté ${i.quantity} décès dans ${l.code}`, `/lots/${l.id}`, 'ACTION', i.cause ?? null);
    return ctx.v.rearingLot(l);
  });
  r.post('/rearing-lots/:id/move', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(moveLotInput);
    const h = by(ctx.db.housings, i.housingId, 'Bâtiment');
    const n = ctx.v.lotCounts(l).current;
    if (ctx.v.housing(h).free < n) throw new ApiProblem(409, 'CAPACITY_EXCEEDED', `${h.name} n’a que ${ctx.v.housing(h).free} places`);
    l.housingId = h.id;
    ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: l.id, date: i.date, type: 'MOVE', quantity: 0, detail: h.name, batchId: null });
    ctx.log('RearingLot', l.id, `a déplacé ${l.code} vers ${h.name}`, `/lots/${l.id}`, 'ACTION');
    return ctx.v.rearingLot(l);
  });
  r.post('/rearing-lots/:id/adjust', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(adjustLotInput);
    if (ctx.v.lotCounts(l).current + i.delta < 0) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', 'L’effectif ne peut pas être négatif');
    ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: l.id, date: i.date, type: 'ADJUSTMENT', quantity: i.delta, detail: i.reason, batchId: null });
    ctx.log('RearingLot', l.id, `a corrigé l’effectif de ${l.code} (${i.delta > 0 ? '+' : ''}${i.delta})`, `/lots/${l.id}`, 'UPDATE', i.reason);
    return ctx.v.rearingLot(l);
  });
  r.post('/rearing-lots/:id/split', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(splitLotInput);
    const n = ctx.v.lotCounts(l).current;
    if (i.males + i.females > n) throw new ApiProblem(409, 'INSUFFICIENT_AVAILABLE', `Le lot n’a que ${n} sujets`);
    const children: DbRearingLot[] = [];
    for (const [sex, q] of [['MALE', i.males], ['FEMALE', i.females]] as const) {
      if (!q) continue;
      decrement(ctx, l, q, i.date, 'SPLIT_OUT', sex);
      const child: DbRearingLot = { ...l, id: newId(), ...ctx.stamp(), code: `${l.code}-${sex === 'MALE' ? 'M' : 'F'}`, sex, parentId: l.id, status: 'ACTIVE' };
      ctx.db.rearingLots.push(child);
      ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: child.id, date: i.date, type: 'SPLIT_IN', quantity: q, detail: l.code, batchId: null });
      children.push(child);
    }
    ctx.log('RearingLot', l.id, `a séparé ${l.code} par sexe`, `/lots/${l.id}`, 'ACTION');
    return children.map((c) => ctx.v.rearingLot(c));
  });
  r.post('/rearing-lots/:id/promote', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(promoteInput);
    decrement(ctx, l, i.count, i.date, 'PROMOTION', i.sex);
    for (let k = 0; k < i.count; k++) {
      const prefix = i.sex === 'MALE' ? 'M' : 'F';
      const tag = `${prefix}-${String(ctx.db.animals.filter((a) => a.sex === i.sex).length + 1).padStart(3, '0')}`;
      const a = { id: newId(), ...ctx.stamp(), tag, sex: i.sex, breedId: l.breedId, status: (i.groupId ? 'ACTIVE_BREEDER' : 'GROWING') as 'GROWING', origin: 'BORN_ON_FARM' as const, generation: 1, hatchedOn: l.hatchedOn, acquiredOn: null, supplierName: null, lotId: l.id, notes: null };
      ctx.db.animals.push(a);
      if (i.groupId) ctx.db.assignments.push({ id: newId(), ...ctx.stamp(), animalId: a.id, groupId: i.groupId, from: i.date, to: null });
    }
    ctx.log('RearingLot', l.id, `a gardé ${i.count} sujets de ${l.code} comme reproducteurs`, `/lots/${l.id}`, 'ACTION');
    return ctx.v.rearingLot(l);
  });
  r.post('/rearing-lots/:id/weighings', (ctx) => {
    const l = lotOf(ctx);
    const i = ctx.parse(weighingInput);
    ctx.db.lotEvents.push({ id: newId(), ...ctx.stamp(), lotId: l.id, date: i.date, type: 'ADJUSTMENT', quantity: 0, detail: `Pesée : ${Math.round(i.totalGrams / i.sampleSize)} g en moyenne`, batchId: null });
    ctx.log('RearingLot', l.id, `a pesé ${l.code}`, `/lots/${l.id}`, 'ACTION');
    return ctx.v.rearingLot(l);
  });
}
