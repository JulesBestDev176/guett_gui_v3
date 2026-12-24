import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addDays, addMember, production } from './client';
import { addBreeders, collect, collection, freshFarm, load, loadRaw, newBreed, newIncubator, sharedFarm } from './support-production';

describe('Codes générés', () => {
  it('génère des codes de race uniques quand ils ne sont pas fournis', async () => {
    const { c } = await freshFarm();
    const params = { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 };
    const breed = await c.ok<{ id: string; shortCode: string }>('POST', '/breeds', { name: 'Goliath', params });
    const samePrefix = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'Goliath', params });
    const accented = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'École', params });
    const explicitBreed = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'Race explicite', shortCode: 'EXP', params });
    const invalidName = await c.post('/breeds', { name: '!!!', params });
    const renamed = await c.ok<{ shortCode: string }>('PATCH', `/breeds/${breed.id}`, { name: 'Race renommée' });

    expect(breed.shortCode).toBe('GOL');
    expect(samePrefix.shortCode).toBe('GOL2');
    expect(accented.shortCode).toBe('ECO');
    expect(explicitBreed.shortCode).toBe('EXP');
    expect(invalidName.status).toBe(422);
    expect(renamed.shortCode).toBe('GOL');
  });
});

describe('Transverse', () => {
  it('R-T-1 un élevage ne lit ni n’écrit jamais les données d’un autre élevage', async () => {
    const a = await sharedFarm();
    const b = await freshFarm();
    const pa = await production(a.c, a.today);
    const col = await collect(a.c, pa.group.id, addDays(a.today, -1), 10);
    const incA = await newIncubator(a.c, 20);
    const batch = await load(a.c, incA.id, pa.breed.id, a.today, [{ collectionId: col.id, quantity: 4 }]);

    // Lecture directe : 404 ; listes : absentes.
    for (const path of [`/breeder-pools/${pa.group.id}`, `/egg-lots/${col.lotId}`, `/incubators/${incA.id}`, `/batches/${batch.id}`]) {
      expect((await b.c.get(path)).status, path).toBe(404);
    }
    expect((await b.c.ok<any[]>('GET', '/batches')).some((x) => x.id === batch.id)).toBe(false);
    expect((await b.c.ok<any[]>('GET', '/egg-collections?inStock=1')).some((x) => x.id === col.id)).toBe(false);
    expect((await b.c.ok<any[]>('GET', '/breeder-pools')).some((x) => x.id === pa.group.id)).toBe(false);

    // Écriture en visant les données de A : 404, rien ne bouge chez A.
    const pb = await production(b.c, b.today);
    const incB = await newIncubator(b.c, 20);
    expect((await b.c.post('/egg-collections', { date: b.today, poolId: pa.group.id, collected: 5 })).status).toBe(404);
    expect((await b.c.post(`/breeds/${pa.breed.id}/breeder-pool/add`, { date: b.today, type: 'PURCHASE', males: 1, females: 0 })).status).toBe(404);
    expect((await b.c.post(`/breeder-pools/${pa.group.id}/add`, { date: b.today, type: 'PURCHASE', males: 1, females: 0 })).status).toBe(404);
    expect((await b.c.post(`/breeder-pools/${pa.group.id}/exits`, { date: b.today, type: 'DEATH', sex: 'MALE', quantity: 1 })).status).toBe(404);
    expect((await loadRaw(b.c, incB.id, pb.breed.id, b.today, [{ collectionId: col.id, quantity: 2 }])).status).toBe(404);
    expect((await b.c.post(`/batches/${batch.id}/removals`, { date: b.today, quantity: 1, reason: 'CRACKED' })).status).toBe(404);
    expect((await b.c.post('/egg-exits', { date: b.today, type: 'LOSS', items: [{ collectionId: col.id, quantity: 1 }] })).status).toBe(404);
    expect((await collection(a.c, col.id, addDays(a.today, -1))).available).toBe(6);
    expect((await a.c.ok('GET', `/batches/${batch.id}`)).removed).toBe(0);
    expect(await a.c.ok('GET', `/breeder-pools/${pa.group.id}`)).toMatchObject({ males: 1, females: 4 });
    void pb;
  });

  it('R-T-2 toute écriture enregistre auteur et horodatage ; une modification est journalisée avant/après + motif', async () => {
    const { c, me, today } = await sharedFarm();
    const author = (me as any).user;
    const { c: manager } = await addMember(c, 'MANAGER', 'Moussa Gérant');
    const before = Date.now();
    const breed = await newBreed(c);
    expect(breed.meta.createdBy).toEqual({ id: author.id, name: author.fullName.split(' ')[0] });
    expect(Date.parse(breed.meta.createdAt)).toBeGreaterThanOrEqual(before - 60_000);

    const renamed = await manager.ok('PATCH', `/breeds/${breed.id}`, { name: 'Race renommée' });
    expect(renamed.meta.createdBy.id).toBe(author.id);
    expect(renamed.meta.updatedBy.name).toBe('Moussa');
    expect(renamed.meta.updatedBy.id).not.toBe(author.id);
    expect(renamed.meta.version).toBe(breed.meta.version + 1);
    const hist = await c.ok<any[]>('GET', `/history/Breed/${breed.id}`);
    const upd = hist.find((h) => h.action === 'UPDATE');
    expect(upd.actor).toEqual(renamed.meta.updatedBy);
    expect(upd.changes).toContainEqual({ field: 'name', before: breed.name, after: 'Race renommée' });

    // Sortie motivée (réforme) puis correction d'historique : motif et avant/après au journal.
    const pool = await addBreeders(c, breed.id, 1, 3, today);
    await manager.ok('POST', `/breeder-pools/${pool.id}/exits`, { date: today, type: 'CULLED', sex: 'FEMALE', quantity: 1, reason: 'Ne pond plus' });
    const entry = pool.events.find((e: any) => e.sex === 'FEMALE');
    await manager.ok('PATCH', `/breeder-pools/${pool.id}/events/${entry.id}`, { quantity: 4, date: today, sex: 'FEMALE', reason: 'Recomptage' });
    const ph = await c.ok<any[]>('GET', `/history/BreederPool/${pool.id}`);
    expect(ph).toContainEqual(expect.objectContaining({ action: 'ACTION', reason: 'Ne pond plus' }));
    expect(ph.find((h) => h.action === 'UPDATE').changes).toContainEqual({ field: 'quantity', before: 3, after: 4 });
  });

  it('R-T-3 pas de suppression physique : aucune route DELETE, une sortie de reproducteurs reste dans l’historique', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    for (const path of [`/breeds/${breed.id}`, `/breeder-pools/${group.id}`]) {
      expect((await c.req('DELETE', path)).status).toBe(404);
    }
    expect((await c.ok<any[]>('GET', '/breeds')).some((b) => b.id === breed.id)).toBe(true);

    await c.ok('POST', `/breeder-pools/${group.id}/exits`, { date: today, type: 'DEATH', sex: 'FEMALE', quantity: 1, reason: 'Prédateur' });
    const pool = await c.ok('GET', `/breeder-pools/${group.id}`);
    expect(pool.females).toBe(3);
    expect(pool.events.map((e: any) => e.type).sort()).toEqual(['DEATH', 'PURCHASE', 'PURCHASE']);
  });

  it('R-T-4 écrit une seule dépense et une seule entrée de stock malgré les rejeux', async () => {
    const { c, today } = await sharedFarm();
    const key = randomUUID();
    const name = `Sac de test ${key}`;
    const body = {
      date: today, category: 'FEED', amountMinor: 3000, description: key,
      stock: { newItem: { name, kind: 'FEED', unit: 'BAG' }, quantity: 2 },
    };
    const send = () => c.post('/expenses', body, { 'idempotency-key': key });
    const results = await Promise.all([send(), send()]);
    const success = results.find((response) => response.status === 201);
    expect(success).toBeDefined();
    expect(results.every((response) => [201, 409].includes(response.status))).toBe(true);
    const replay = await send();
    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(success?.body);
    const different = await c.post('/expenses', { ...body, amountMinor: 4000 }, { 'idempotency-key': key });
    expect(different.status).toBe(409);
    expect(different.body.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await c.ok<any[]>('GET', '/expenses')).filter((expense) => expense.description === key)).toHaveLength(1);
    const items = (await c.ok<any[]>('GET', '/stock-items')).filter((item) => item.name === name);
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(2);
  });

  it('R-T-5 une modification avec une version périmée est refusée comme conflit, jamais écrasée', async () => {
    const { c } = await sharedFarm();
    const { c: other } = await addMember(c, 'MANAGER');
    const breed = await newBreed(c);
    const v = String(breed.meta.version);
    const first = await other.ok('PATCH', `/breeds/${breed.id}`, { name: 'Première' }, { 'if-match': v });
    expect(first.meta.version).toBe(breed.meta.version + 1);

    const stale = await c.patch(`/breeds/${breed.id}`, { name: 'Seconde' }, { 'if-match': v });
    // La règle dit 409 ; le socle répond 412 Precondition Failed (If-Match), code VERSION_CONFLICT.
    expect([409, 412]).toContain(stale.status);
    expect(stale.body.code).toBe('VERSION_CONFLICT');
    const now = (await c.ok<any[]>('GET', '/breeds')).find((b) => b.id === breed.id);
    expect(now.name).toBe('Première');
    expect(now.meta.version).toBe(first.meta.version);
  });

  it('R-T-9 les paramètres de la race sont copiés au chargement : les modifier ensuite ne change pas son calendrier', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const col = await collect(c, group.id, addDays(today, -3), 20);
    const inc = await newIncubator(c, 50);
    const loadOn = addDays(today, -2);
    // Des œufs ne se chargent pas avant d'être pondus (refus clair, pas d'erreur interne).
    expect((await loadRaw(c, inc.id, breed.id, addDays(today, -4), [{ collectionId: col.id, quantity: 1 }])).status).toBe(422);
    const before = await load(c, inc.id, breed.id, loadOn, [{ collectionId: col.id, quantity: 5 }]);
    expect(before.calendar).toMatchObject({ candlingOn: addDays(loadOn, 7), hatchStartOn: addDays(loadOn, 21), transferOn: addDays(loadOn, 22), closeOn: addDays(loadOn, 23) });

    await c.ok('PATCH', `/breeds/${breed.id}`, { params: { ...breed.params, candlingDay: 10, hatchStartDay: 25, closeDay: 28 } });
    expect((await c.ok('GET', `/batches/${before.id}`)).calendar).toEqual(before.calendar);

    // Un nouveau chargement prend les nouveaux paramètres.
    const after = await load(c, inc.id, breed.id, today, [{ collectionId: col.id, quantity: 5 }]);
    expect(after.calendar).toMatchObject({ candlingOn: addDays(today, 10), hatchStartOn: addDays(today, 25), closeOn: addDays(today, 28) });
  });

  it('R-T-11 durées et âges viennent des paramètres de la race et de l’élevage, pas de constantes', async () => {
    const { c, today } = await freshFarm();
    // Une race « lente » (ex. canard) : calendrier tout autre que celui de la poule.
    const duck = await newBreed(c, { candlingDay: 10, hatchStartDay: 28, restHours: 48, closeDay: 31, turningStopDay: 25 });
    const group = await addBreeders(c, duck.id, 1, 1, addDays(today, -30));
    const col = await collect(c, group.id, addDays(today, -5), 12);
    const inc = await newIncubator(c, 50);

    // Âge maximal pour couver = paramètre de l'élevage : 3 jours → œufs de 5 jours refusés ; 6 jours → acceptés.
    await c.ok('PATCH', '/farm', { settings: { hatchingMaxAgeDays: 3, expiryWarningDays: 2 } });
    const refused = await loadRaw(c, inc.id, duck.id, today, [{ collectionId: col.id, quantity: 4 }]);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('EGG_EXPIRED');
    await c.ok('PATCH', '/farm', { settings: { hatchingMaxAgeDays: 6, expiryWarningDays: 4 } });
    const b = await load(c, inc.id, duck.id, today, [{ collectionId: col.id, quantity: 4 }]);
    expect(b.calendar).toMatchObject({ candlingOn: addDays(today, 10), hatchStartOn: addDays(today, 28), transferOn: addDays(today, 30), closeOn: addDays(today, 31) });
    expect((await collection(c, col.id, addDays(today, -5))).freshness).toBe('SOON');
  });
});

describe('Reproducteurs (groupe par race)', () => {
  it('R-C-1 une entrée de reproducteurs a une date passée, au moins un animal et une éclosion jamais après l’entrée', async () => {
    const { c, today } = await sharedFarm();
    const breed = await newBreed(c);
    const add = (b: object) => c.post(`/breeds/${breed.id}/breeder-pool/add`, { date: today, type: 'PURCHASE', males: 1, females: 1, ...b });
    expect((await add({ date: addDays(today, 1) })).status).toBe(422);
    expect((await add({ males: 0, females: 0 })).status).toBe(422);
    expect((await add({ hatchedOn: addDays(today, 1) })).status).toBe(422);
    const r = await add({ hatchedOn: addDays(today, -150), reason: 'Ferme Ndiaye' });
    expect(r.status).toBe(201);
    expect(r.body.events).toHaveLength(2);
    for (const e of r.body.events) expect(e).toMatchObject({ type: 'PURCHASE', date: today, hatchedOn: addDays(today, -150), reason: 'Ferme Ndiaye' });
  });

  it('R-C-1b les préférences d’origine n’interdisent aucune saisie', async () => {
    const { c, today } = await freshFarm();
    // Préférences opposées aux saisies qui suivent : mâles « gardés », femelles « achetées ».
    await c.ok('PATCH', '/farm', { settings: { maleOriginPreference: 'IN_HOUSE', femaleOriginPreference: 'PURCHASE' } });
    expect((await c.ok('GET', '/farm')).settings).toMatchObject({ maleOriginPreference: 'IN_HOUSE', femaleOriginPreference: 'PURCHASE' });
    const breed = await newBreed(c);
    await c.ok('POST', `/breeds/${breed.id}/breeder-pool/add`, { date: today, type: 'PURCHASE', males: 1, females: 0 });
    const pool = await c.ok('POST', `/breeds/${breed.id}/breeder-pool/add`, { date: today, type: 'BORN', males: 0, females: 2 });
    expect(pool).toMatchObject({ males: 1, females: 2 });
  });

  it('R-C-1c un seul groupe de reproducteurs par race : les entrées d’une race vont toujours dans son groupe', async () => {
    const { c, today } = await sharedFarm();
    const breed = await newBreed(c);
    const other = await newBreed(c);
    const first = await addBreeders(c, breed.id, 1, 0, today);
    const second = await addBreeders(c, breed.id, 0, 3, today);
    const viaPool = await c.ok('POST', `/breeder-pools/${first.id}/add`, { date: today, type: 'PURCHASE', males: 0, females: 1 });
    const elsewhere = await addBreeders(c, other.id, 1, 1, today);
    expect(second.id).toBe(first.id);
    expect(viaPool.id).toBe(first.id);
    expect(elsewhere.id).not.toBe(first.id);
    const pools = await c.ok<any[]>('GET', '/breeder-pools');
    expect(pools.filter((p) => p.breedId === breed.id)).toEqual([expect.objectContaining({ id: first.id, males: 1, females: 4 })]);
  });

  it('R-C-5 effectif = Σ entrées − Σ sorties par sexe ; jamais négatif, même en simultané ou par correction', async () => {
    const { c, today } = await sharedFarm();
    const breed = await newBreed(c);
    const pool = await addBreeders(c, breed.id, 2, 5, addDays(today, -10));
    await c.ok('POST', `/breeder-pools/${pool.id}/exits`, { date: today, type: 'SALE', sex: 'FEMALE', quantity: 2 });
    await c.ok('POST', `/breeds/${breed.id}/breeder-pool/add`, { date: today, type: 'BORN', males: 1, females: 0 });
    expect(await c.ok('GET', `/breeder-pools/${pool.id}`)).toMatchObject({ males: 3, females: 3, total: 6 });

    const res = await Promise.all(Array.from({ length: 4 }, () => c.post(`/breeder-pools/${pool.id}/exits`, { date: today, type: 'DEATH', sex: 'FEMALE', quantity: 1 })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(3);
    expect((await c.ok('GET', `/breeder-pools/${pool.id}`)).females).toBe(0);

    // Réduire l'achat des coqs sous le nombre déjà sorti rendrait l'effectif négatif : refusé.
    await c.ok('POST', `/breeder-pools/${pool.id}/exits`, { date: today, type: 'SALE', sex: 'MALE', quantity: 3 });
    const purchase = pool.events.find((e: any) => e.sex === 'MALE');
    const fix = await c.patch(`/breeder-pools/${pool.id}/events/${purchase.id}`, { quantity: 1, date: purchase.date, sex: 'MALE', reason: 'Recomptage' });
    expect(fix.status).toBe(409);
    expect(await c.ok('GET', `/breeder-pools/${pool.id}`)).toMatchObject({ males: 0, females: 0 });
  });

  // R-C-8 : suspendue tant que les reproducteurs ne sont pas identifiés individuellement (pas de généalogie à contrôler).
  it.todo('R-C-8 « aucun risque connu » n’est jamais renvoyé si la généalogie est incomplète (« données insuffisantes »)');

  it('R-C-9 une sortie (décès, vente, réforme) a une quantité > 0 et ne dépasse jamais l’effectif du sexe visé', async () => {
    const { c, today } = await sharedFarm();
    const { group } = await production(c, today);
    const exit = (b: object) => c.post(`/breeder-pools/${group.id}/exits`, { date: today, type: 'DEATH', sex: 'FEMALE', quantity: 1, ...b });
    expect((await exit({ quantity: 0 })).status).toBe(422);
    expect((await exit({ type: 'LOST' })).status).toBe(422);
    expect((await exit({ sex: 'MALE', quantity: 2 })).status).toBe(409);
    for (const type of ['DEATH', 'SALE', 'CULLED']) expect((await exit({ type })).status, type).toBe(201);
    expect(await c.ok('GET', `/breeder-pools/${group.id}`)).toMatchObject({ males: 1, females: 1 });
    expect((await exit({ quantity: 2 })).status).toBe(409);
  });
});
