import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addDays, addMember, production } from './client';
import { assign, collect, collection, freshFarm, load, loadRaw, newAnimal, newBreed, newGroup, newIncubator, sharedFarm } from './support-production';

describe('Codes générés', () => {
  it('génère des codes de race et de groupe uniques quand ils ne sont pas fournis', async () => {
    const { c } = await freshFarm();
    const params = { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 };
    const breed = await c.ok<{ id: string; shortCode: string }>('POST', '/breeds', { name: 'Goliath', params });
    const samePrefix = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'Goliath', params });
    const accented = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'École', params });
    const firstGroup = await c.ok<{ code: string }>('POST', '/groups', { name: 'Groupe A', breedId: breed.id });
    const secondGroup = await c.ok<{ code: string }>('POST', '/groups', { name: 'Groupe B', breedId: breed.id });
    const explicitBreed = await c.ok<{ shortCode: string }>('POST', '/breeds', { name: 'Race explicite', shortCode: 'EXP', params });
    const explicitGroup = await c.ok<{ code: string }>('POST', '/groups', { code: 'MANUEL', name: 'Groupe explicite', breedId: breed.id });
    const invalidName = await c.post('/breeds', { name: '!!!', params });
    const renamed = await c.ok<{ shortCode: string }>('PATCH', `/breeds/${breed.id}`, { name: 'Race renommée' });

    expect(breed.shortCode).toBe('GOL');
    expect(samePrefix.shortCode).toBe('GOL2');
    expect(accented.shortCode).toBe('ECO');
    expect(firstGroup.code).toBe('G1');
    expect(secondGroup.code).toBe('G2');
    expect(explicitBreed.shortCode).toBe('EXP');
    expect(explicitGroup.code).toBe('MANUEL');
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
    for (const path of [`/groups/${pa.group.id}`, `/animals/${pa.animals[0].id}`, `/egg-lots/${col.lotId}`, `/incubators/${incA.id}`, `/batches/${batch.id}`]) {
      expect((await b.c.get(path)).status, path).toBe(404);
    }
    expect((await b.c.ok<any[]>('GET', '/batches')).some((x) => x.id === batch.id)).toBe(false);
    expect((await b.c.ok<any[]>('GET', '/egg-collections?inStock=1')).some((x) => x.id === col.id)).toBe(false);
    expect((await b.c.ok<any[]>('GET', '/animals')).some((x) => x.id === pa.animals[0].id)).toBe(false);

    // Écriture en visant les données de A : 404, rien ne bouge chez A.
    const pb = await production(b.c, b.today);
    const incB = await newIncubator(b.c, 20);
    expect((await b.c.post('/egg-collections', { date: b.today, groupId: pa.group.id, collected: 5 })).status).toBe(404);
    expect((await b.c.post('/groups', { code: 'X1', name: 'Volé', breedId: pa.breed.id })).status).toBe(404);
    expect((await b.c.post(`/groups/${pb.group.id}/assign`, { animalId: pa.animals[1].id, from: b.today })).status).toBe(404);
    expect((await loadRaw(b.c, incB.id, pb.breed.id, b.today, [{ collectionId: col.id, quantity: 2 }])).status).toBe(404);
    expect((await b.c.post(`/batches/${batch.id}/removals`, { date: b.today, quantity: 1, reason: 'CRACKED' })).status).toBe(404);
    expect((await b.c.post('/egg-exits', { date: b.today, type: 'LOSS', items: [{ collectionId: col.id, quantity: 1 }] })).status).toBe(404);
    expect((await collection(a.c, col.id, addDays(a.today, -1))).available).toBe(6);
    expect((await a.c.ok('GET', `/batches/${batch.id}`)).removed).toBe(0);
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

    // Changement d'état motivé (réforme) : avant/après et motif au journal.
    const female = await newAnimal(c, breed.id, 'FEMALE', today);
    await manager.ok('POST', `/animals/${female.id}/events`, { type: 'CULLED', date: today, reason: 'Ne pond plus' });
    const ah = await c.ok<any[]>('GET', `/history/Animal/${female.id}`);
    expect(ah).toContainEqual(expect.objectContaining({ action: 'UPDATE', reason: 'Ne pond plus', changes: [{ field: 'status', before: 'GROWING', after: 'CULLED' }] }));
  });

  it('R-T-3 pas de suppression physique : aucune route DELETE, un animal sorti reste consultable', async () => {
    const { c, today } = await sharedFarm();
    const { breed, animals } = await production(c, today);
    for (const path of [`/breeds/${breed.id}`, `/animals/${animals[1].id}`]) {
      expect((await c.req('DELETE', path)).status).toBe(404);
    }
    expect((await c.ok<any[]>('GET', '/breeds')).some((b) => b.id === breed.id)).toBe(true);

    await c.ok('POST', `/animals/${animals[1].id}/events`, { type: 'DEATH', date: today, reason: 'Prédateur' });
    expect((await c.ok('GET', `/animals/${animals[1].id}`)).status).toBe('DEAD');
    expect((await c.ok<any[]>('GET', '/animals?status=out')).map((a) => a.id)).toContain(animals[1].id);
    expect((await c.ok<any[]>('GET', '/animals')).map((a) => a.id)).not.toContain(animals[1].id);
  });

  it('R-T-4 une même Idempotency-Key rejouée renvoie la même réponse sans nouvelle écriture', async () => {
    const { c, today } = await sharedFarm();
    const { group } = await production(c, today);
    const key = randomUUID();
    const body = { name: 'Race rejouée', shortCode: 'REJ', params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } };
    const first = await c.post('/breeds', body, { 'idempotency-key': key });
    const replay = await c.post('/breeds', body, { 'idempotency-key': key });
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(first.body);
    expect((await c.ok<any[]>('GET', '/breeds')).filter((b) => b.shortCode === 'REJ')).toHaveLength(1);

    // Rejeu d'une sortie de stock : le disponible ne baisse qu'une fois.
    const col = await collect(c, group.id, today, 10);
    const exitKey = randomUUID();
    const exit = { date: today, type: 'LOSS', items: [{ collectionId: col.id, quantity: 3 }] };
    expect((await c.post('/egg-exits', exit, { 'idempotency-key': exitKey })).status).toBe(201);
    expect((await c.post('/egg-exits', exit, { 'idempotency-key': exitKey })).status).toBe(201);
    expect((await collection(c, col.id, today)).available).toBe(7);

    // Même clé, autre corps : conflit, rien n'est écrit.
    const other = await c.post('/egg-exits', { ...exit, items: [{ collectionId: col.id, quantity: 1 }] }, { 'idempotency-key': exitKey });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await collection(c, col.id, today)).available).toBe(7);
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
    const group = await newGroup(c, duck.id);
    const male = await newAnimal(c, duck.id, 'MALE', today);
    const female = await newAnimal(c, duck.id, 'FEMALE', today);
    await assign(c, group.id, male.id, addDays(today, -30));
    await assign(c, group.id, female.id, addDays(today, -30));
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

describe('Cheptel et groupes', () => {
  it('R-C-1 un animal acheté (mâle ou femelle) a fournisseur et date d’achat ; génération G0', async () => {
    const { c, today } = await sharedFarm();
    const breed = await newBreed(c);
    for (const sex of ['MALE', 'FEMALE'] as const) {
      const a = await c.ok('POST', '/animals', { sex, breedId: breed.id, origin: 'PURCHASED', acquiredOn: addDays(today, -3), supplierName: 'Ferme Ndiaye' });
      expect(a).toMatchObject({ sex, origin: 'PURCHASED', generation: 0, acquiredOn: addDays(today, -3), supplierName: 'Ferme Ndiaye', probableSires: [] });
    }
    // Sans date d'achat : refusé. (La lignée déclarée n'existe pas encore dans le contrat : voir le rapport.)
    const noDate = await c.post('/animals', { sex: 'MALE', breedId: breed.id, origin: 'PURCHASED', supplierName: 'Ferme Ndiaye' });
    expect(noDate.status).toBe(422);
  });

  it('R-C-1b les préférences d’origine n’interdisent aucune saisie', async () => {
    const { c, today } = await freshFarm();
    // Préférences opposées aux saisies qui suivent : mâles « gardés », femelles « achetées ».
    await c.ok('PATCH', '/farm', { settings: { maleOriginPreference: 'IN_HOUSE', femaleOriginPreference: 'PURCHASE' } });
    expect((await c.ok('GET', '/farm')).settings).toMatchObject({ maleOriginPreference: 'IN_HOUSE', femaleOriginPreference: 'PURCHASE' });
    const breed = await newBreed(c);
    const group = await newGroup(c, breed.id);
    const male = await c.ok('POST', '/animals', { sex: 'MALE', breedId: breed.id, origin: 'PURCHASED', acquiredOn: today, supplierName: 'Marché', groupId: group.id });
    const female = await c.ok('POST', '/animals', { sex: 'FEMALE', breedId: breed.id, origin: 'INITIAL_IMPORT', hatchedOn: addDays(today, -200) });
    await assign(c, group.id, female.id, today);
    const g = await c.ok('GET', `/groups/${group.id}`);
    expect(g.members.map((m: any) => m.animalId).sort()).toEqual([male.id, female.id].sort());
  });

  it('R-C-1c un groupe a une seule race : un reproducteur d’une autre race est refusé', async () => {
    const { c, today } = await sharedFarm();
    const { group, breed } = await production(c, today);
    const other = await newBreed(c);
    const stranger = await newAnimal(c, other.id, 'MALE', today);
    const r = await c.post(`/groups/${group.id}/assign`, { animalId: stranger.id, from: today });
    expect(r.status).toBe(409);
    // Même refus quand l'animal est créé directement dans le groupe.
    const direct = await c.post('/animals', { sex: 'FEMALE', breedId: other.id, origin: 'INITIAL_IMPORT', groupId: group.id });
    expect(direct.status).toBe(409);
    const g = await c.ok('GET', `/groups/${group.id}`);
    expect(g.breedId).toBe(breed.id);
    expect(g.members).toHaveLength(5);
    expect((await c.ok('GET', `/animals/${stranger.id}`)).groupId).toBeNull();
  });

  it('R-C-3 pères probables = coqs du groupe d’origine des œufs à la date de collecte, même sortis depuis', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group, animals } = await production(c, today);
    const sire = animals[0];
    const d = addDays(today, -40);
    // Coq arrivé après la ponte et coq d'un autre groupe : jamais pères probables.
    const late = await newAnimal(c, breed.id, 'MALE', today);
    await assign(c, group.id, late.id, addDays(d, 5));
    const group2 = await newGroup(c, breed.id);
    const elsewhere = await newAnimal(c, breed.id, 'MALE', today);
    await assign(c, group2.id, elsewhere.id, addDays(d, -10));

    const col = await collect(c, group.id, d, 10);
    await collect(c, group2.id, d, 10);
    const inc = await newIncubator(c, 50);
    const batch = await load(c, inc.id, breed.id, addDays(d, 1), [{ collectionId: col.id, quantity: 8 }]);
    await c.ok('POST', `/batches/${batch.id}/hatches`, { date: addDays(d, 22), alive: 6, weak: 0, deadAtHatch: 0 });
    const housing = await c.ok('POST', '/housings', { name: 'Poussinière', kind: 'BROODER', capacity: 100 });
    const lot = await c.ok('POST', '/transfers', { date: addDays(d, 23), sources: [{ batchId: batch.id, quantity: 6 }], target: { kind: 'NEW', housingId: housing.id }, vaccinate: false });
    await c.ok('POST', `/rearing-lots/${lot.id}/promote`, { date: today, count: 1, sex: 'FEMALE' });

    const born = (await c.ok<any[]>('GET', '/animals')).find((a) => a.origin === 'BORN_ON_FARM');
    expect(born.probableSires).toEqual([sire.tag]);
    // Présentés comme « probables » seulement : aucun champ de père certain.
    expect(born).not.toHaveProperty('sireId');
    expect(born).not.toHaveProperty('fatherId');

    // Le coq vendu depuis reste père probable : la composition est celle du jour de ponte.
    await c.ok('POST', `/animals/${sire.id}/events`, { type: 'SOLD', date: addDays(today, -5) });
    expect((await c.ok('GET', `/animals/${born.id}`)).probableSires).toEqual([sire.tag]);
  });

  it('R-C-4 la fin d’une affectation précède le début de la suivante (pas de double appartenance)', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group: a, animals } = await production(c, today);
    const male = animals[0];
    const b = await newGroup(c, breed.id);
    const female = await newAnimal(c, breed.id, 'FEMALE', today);
    await assign(c, b.id, female.id, addDays(today, -60));
    const switchOn = addDays(today, -10);
    await assign(c, b.id, male.id, switchOn);

    // La veille du changement, le coq est dans A ; le jour même, dans B seulement.
    const eve = addDays(switchOn, -1);
    expect((await collect(c, a.id, eve, 5)).fertility).toBe('FERTILE_EXPECTED');
    expect((await collect(c, a.id, switchOn, 5)).fertility).toBe('NON_FERTILE');
    expect((await collect(c, b.id, eve, 5)).fertility).toBe('NON_FERTILE');
    expect((await collect(c, b.id, switchOn, 5)).fertility).toBe('FERTILE_EXPECTED');

    const ga = await c.ok('GET', `/groups/${a.id}`);
    const gb = await c.ok('GET', `/groups/${b.id}`);
    expect(ga.members.some((m: any) => m.animalId === male.id)).toBe(false);
    expect(gb.members.find((m: any) => m.animalId === male.id)?.since).toBe(switchOn);
    expect((await c.ok('GET', `/animals/${male.id}`)).groupId).toBe(b.id);
  });

  it('R-C-5 composition à la date D = affectations avec début ≤ D et (fin vide ou fin ≥ D)', async () => {
    const { c, today } = await sharedFarm();
    const breed = await newBreed(c);
    const group = await newGroup(c, breed.id);
    const hen = await newAnimal(c, breed.id, 'FEMALE', today);
    const cock = await newAnimal(c, breed.id, 'MALE', today);
    await assign(c, group.id, hen.id, addDays(today, -30));
    const start = addDays(today, -20);
    await assign(c, group.id, cock.id, start);

    expect((await collect(c, group.id, addDays(start, -1), 5)).fertility).toBe('NON_FERTILE');
    expect((await collect(c, group.id, start, 5)).fertility).toBe('FERTILE_EXPECTED');
    expect((await collect(c, group.id, addDays(today, -1), 5)).fertility).toBe('FERTILE_EXPECTED');
    expect((await c.ok('GET', `/groups/${group.id}`)).males).toBe(1);

    // Retrait du coq aujourd'hui : fin = aujourd'hui, il compte encore ce jour-là (fin ≥ D).
    await c.ok('POST', `/groups/${group.id}/remove/${cock.id}`);
    expect((await collect(c, group.id, today, 5)).fertility).toBe('FERTILE_EXPECTED');
  });

  // R-C-8 : aucun contrôle de consanguinité ne renvoie de statut « aucun risque connu » / « données insuffisantes »
  // (la tâche T5.5 n'est pas faite) : rien d'observable dans l'API ni de logique dans libs/domain.
  it.todo('R-C-8 « aucun risque connu » n’est jamais renvoyé si la généalogie est incomplète (« données insuffisantes »)');

  it('R-C-9 un animal vendu, mort ou réformé ne peut plus être affecté ; ses affectations sont fermées à la date de l’événement', async () => {
    const { c, today } = await sharedFarm();
    const { group, animals } = await production(c, today);
    const cock = animals[0];
    const soldOn = addDays(today, -10);
    await c.ok('POST', `/animals/${cock.id}/events`, { type: 'SOLD', date: soldOn, reason: 'Vendu au marché' });

    const g = await c.ok('GET', `/groups/${group.id}`);
    expect(g.males).toBe(0);
    expect(g.noMale).toBe(true);
    expect((await c.ok('GET', `/animals/${cock.id}`)).groupId).toBeNull();

    // Affectation fermée à la date de vente : une ponte saisie en retard d'avant la vente reste fécondable.
    expect((await collect(c, group.id, addDays(soldOn, -2), 5)).fertility).toBe('FERTILE_EXPECTED');
    expect((await collect(c, group.id, addDays(soldOn, 3), 5)).fertility).toBe('NON_FERTILE');

    for (const type of ['SOLD', 'DEATH', 'CULLED'] as const) {
      const a = type === 'SOLD' ? cock : animals[type === 'DEATH' ? 1 : 2];
      if (type !== 'SOLD') await c.ok('POST', `/animals/${a.id}/events`, { type, date: today });
      const r = await c.post(`/groups/${group.id}/assign`, { animalId: a.id, from: today });
      expect(r.status, type).toBe(409);
    }
    expect((await c.ok('GET', `/groups/${group.id}`)).members).toHaveLength(2);
  });
});
