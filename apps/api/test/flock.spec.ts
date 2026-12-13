import { describe, expect, it, vi } from 'vitest';
import { addDays } from './client';
import { hatchedBatches, housing, lotOf, paymentMethod, rearingLot, sharedFarm } from './support-business';

vi.setConfig({ testTimeout: 180_000 });

/** Règles R-L (sortie de couveuse, lots d'élevage, poussinières) vérifiées par l'API réelle. */
describe('Lots d’élevage (R-L)', () => {
  it('R-L-1 la sortie crée ou complète un lot, porte la quantité par chargement et Σ sorties ≤ vivants éclos', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 30 }]);
    const b = batches[0];
    const h = await housing(c);
    const lot = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: b.id, quantity: 20 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    expect(lot.initial).toBe(20);
    expect(lot.current).toBe(20);
    expect(lot.origins).toEqual([{ batchCode: expect.any(String), quantity: 20 }]);
    // Plus que les vivants restants (10) : refusé, rien n'est sorti.
    const over = await c.post('/transfers', { date: today, sources: [{ batchId: b.id, quantity: 11 }], target: { kind: 'EXISTING', lotId: lot.id }, vaccinate: false });
    expect(over.status).toBe(409);
    expect((await lotOf(c, lot.id)).current).toBe(20);
    // Le reste complète le même lot.
    const done = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: b.id, quantity: 10 }], target: { kind: 'EXISTING', lotId: lot.id }, vaccinate: false });
    expect(done.initial).toBe(30);
    expect(done.origins.reduce((a: number, o: any) => a + o.quantity, 0)).toBe(30);
    expect((await c.post('/transfers', { date: today, sources: [{ batchId: b.id, quantity: 1 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false })).status).toBe(409);
  });

  it('R-L-1 sorties simultanées d’un même chargement : jamais plus que les vivants éclos', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 25 }]);
    const h = await housing(c);
    const res = await Promise.all(Array.from({ length: 5 }, () => c.post('/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 10 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(2);
    expect((await c.ok<any[]>('GET', '/housings')).find((x) => x.id === h.id).occupied).toBe(20);
  });

  it('R-L-2 un lot ne mélange pas les races', async () => {
    const { c, today } = await sharedFarm();
    const a = await hatchedBatches(c, today, [{ alive: 20 }]);
    const b = await hatchedBatches(c, today, [{ alive: 20 }]);
    const h = await housing(c);
    const mixed = await c.post('/transfers', { date: today, sources: [{ batchId: a.batches[0].id, quantity: 5 }, { batchId: b.batches[0].id, quantity: 5 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    expect(mixed.status).toBe(422);
    const lotA = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: a.batches[0].id, quantity: 5 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    const into = await c.post('/transfers', { date: today, sources: [{ batchId: b.batches[0].id, quantity: 5 }], target: { kind: 'EXISTING', lotId: lotA.id }, vaccinate: false });
    expect(into.status).toBe(422);
    expect((await lotOf(c, lotA.id)).current).toBe(5);
  });

  it('R-L-2 un lot ne reçoit que des sorties du même jour (sinon nouveau lot)', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ hatchOffset: -2, alive: 20 }, { hatchOffset: -1, alive: 20 }]);
    const h = await housing(c);
    const lot = await c.ok('POST', '/transfers', { date: addDays(today, -1), sources: [{ batchId: batches[0].id, quantity: 20 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    const nextDay = await c.post('/transfers', { date: today, sources: [{ batchId: batches[1].id, quantity: 10 }], target: { kind: 'EXISTING', lotId: lot.id }, vaccinate: false });
    expect(nextDay.status).toBe(422);
    expect((await lotOf(c, lot.id)).initial).toBe(20);
  });

  it('R-L-2 origines mélangées seulement s’il y a plusieurs chargements', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 30 }, { alive: 30 }]);
    const h = await housing(c);
    // Deux sorties du même chargement le même jour : une seule origine.
    const single = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 10 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    const again = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 5 }], target: { kind: 'EXISTING', lotId: single.id }, vaccinate: false });
    expect(again.mixedOrigins).toBe(false);
    // Deux chargements : origines mélangées.
    const mixed = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 5 }, { batchId: batches[1].id, quantity: 10 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    expect(mixed.mixedOrigins).toBe(true);
    expect(mixed.origins).toHaveLength(2);
  });

  it('R-L-3 la date d’éclosion du lot est la première éclosion de ses chargements, l’âge en découle', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ hatchOffset: 0, alive: 20 }, { hatchOffset: -1, alive: 20 }, { hatchOffset: -1, alive: 20 }]);
    const h = await housing(c);
    // Le chargement le plus tardif est cité en premier : la date reste celle du plus précoce.
    const lot = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 10 }, { batchId: batches[1].id, quantity: 10 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    expect(lot.hatchedOn).toBe(addDays(today, -1));
    expect(lot.ageDays).toBe(1);
    // Un lot complété par un chargement éclos plus tôt prend cette date.
    const late = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 10 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    expect(late.hatchedOn).toBe(today);
    expect(late.ageDays).toBe(0);
    const completed = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[2].id, quantity: 10 }], target: { kind: 'EXISTING', lotId: late.id }, vaccinate: false });
    expect(completed.hatchedOn).toBe(addDays(today, -1));
    expect(completed.ageDays).toBe(1);
  });

  it('R-L-4 effectif = initial + entrées − décès − ventes livrées − tris − promotions ± ajustements', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed, housing: h } = await rearingLot(c, today, 50);
    const method = await paymentMethod(c);
    await c.ok('POST', `/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 3, cause: 'Écrasement' });
    await c.ok('POST', `/rearing-lots/${lot.id}/adjust`, { date: today, delta: 2, reason: 'Recomptage' });
    await c.ok('POST', `/rearing-lots/${lot.id}/adjust`, { date: today, delta: -1, reason: 'Recomptage' });
    await c.ok('POST', `/rearing-lots/${lot.id}/split`, { date: today, males: 5, females: 0 });
    await c.ok('POST', `/rearing-lots/${lot.id}/promote`, { date: today, count: 1, sex: 'FEMALE' });
    await c.ok('POST', '/quick-sales', { date: today, breedId: breed.id, product: 'BIRD', ageBracketId: null, quantity: 4, unitPriceMinor: 1000, methodId: method.id, lotId: lot.id });
    const l = await lotOf(c, lot.id);
    expect(l.initial).toBe(50);
    expect(l.deaths).toBe(3);
    expect(l.sold).toBe(4);
    expect(l.current).toBe(50 - 3 + 2 - 1 - 5 - 1 - 4);
    // L'occupation du bâtiment suit l'effectif stocké (lot parent + sous-lot des mâles).
    const hh = (await c.ok<any[]>('GET', '/housings')).find((x) => x.id === h.id);
    expect(hh.occupied).toBe(l.current + 5);
  });

  it('R-L-4 l’effectif n’est jamais négatif, même avec des saisies simultanées', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 20);
    expect((await c.post(`/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 21 })).status).toBe(409);
    expect((await c.post(`/rearing-lots/${lot.id}/adjust`, { date: today, delta: -21, reason: 'Erreur de comptage' })).status).toBe(409);
    expect((await c.post(`/rearing-lots/${lot.id}/split`, { date: today, males: 15, females: 6 })).status).toBe(409);
    const res = await Promise.all(Array.from({ length: 6 }, () => c.post(`/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 6 })));
    const ok = res.filter((r) => r.status === 201).length;
    expect(ok).toBe(3);
    const l = await c.ok('GET', `/rearing-lots/${lot.id}`);
    expect(l.current).toBe(2);
    expect(l.deaths).toBe(18);
  });

  it('R-L-5 tri par sexe : le parent diminue, les sous-lots héritent date d’éclosion, origines et parent', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 30 }, { alive: 30 }]);
    const h = await housing(c);
    const parent = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 20 }, { batchId: batches[1].id, quantity: 20 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
    const children = await c.ok<any[]>('POST', `/rearing-lots/${parent.id}/split`, { date: today, males: 12, females: 15 });
    expect(children).toHaveLength(2);
    const p = await lotOf(c, parent.id);
    expect(p.current).toBe(40 - 27);
    const males = children.find((x) => x.sex === 'MALE');
    const females = children.find((x) => x.sex === 'FEMALE');
    expect(males.current).toBe(12);
    expect(females.current).toBe(15);
    for (const child of children) {
      expect(child.hatchedOn).toBe(p.hatchedOn);
      expect(child.ageDays).toBe(p.ageDays);
      expect(child.mixedOrigins).toBe(true);
      expect(child.origins.map((o: any) => o.batchCode).sort()).toEqual(p.origins.map((o: any) => o.batchCode).sort());
      expect(child.events.find((e: any) => e.type === 'SPLIT_IN').detail).toBe(p.code);
      expect(child.code.startsWith(p.code)).toBe(true);
    }
  });

  it('R-L-6 promotion : le lot diminue d’un par sujet ; l’animal hérite race, date d’éclosion et pères probables', async () => {
    const { c, today } = await sharedFarm();
    const { lot, breed, group } = await rearingLot(c, today, 10);
    const before = await c.ok<any[]>('GET', '/animals');
    const after = await c.ok('POST', `/rearing-lots/${lot.id}/promote`, { date: today, count: 2, sex: 'MALE' });
    expect(after.current).toBe(8);
    const born = (await c.ok<any[]>('GET', '/animals')).filter((a) => !before.some((b) => b.id === a.id));
    expect(born).toHaveLength(2);
    const sires = (await c.ok<any[]>('GET', '/animals')).filter((a) => before.some((b) => b.id === a.id) && a.sex === 'MALE');
    for (const a of born) {
      expect(a.origin).toBe('BORN_ON_FARM');
      expect(a.breedId).toBe(breed.id);
      expect(a.sex).toBe('MALE');
      expect(a.hatchedOn).toBe(lot.hatchedOn);
      // Le coq du groupe d'origine des œufs est un père probable.
      expect(a.probableSires.length).toBeGreaterThan(0);
      expect(sires.some((s) => a.probableSires.includes(s.id) || a.probableSires.includes(s.tag))).toBe(true);
    }
    void group;
  });

  it('R-L-6 promotion depuis un sous-lot trié : les pères probables restent connus', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 10);
    const [females] = await c.ok<any[]>('POST', `/rearing-lots/${lot.id}/split`, { date: today, males: 0, females: 6 });
    const before = await c.ok<any[]>('GET', '/animals');
    await c.ok('POST', `/rearing-lots/${females.id}/promote`, { date: today, count: 1, sex: 'FEMALE' });
    const born = (await c.ok<any[]>('GET', '/animals')).filter((a) => !before.some((b) => b.id === a.id));
    expect(born).toHaveLength(1);
    expect(born[0].hatchedOn).toBe(lot.hatchedOn);
    expect(born[0].probableSires.length).toBeGreaterThan(0);
    expect((await lotOf(c, females.id)).current).toBe(5);
  });

  it('R-L-7 l’occupation d’une poussinière ne dépasse pas sa capacité', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 60 }]);
    const small = await housing(c, 30);
    expect((await c.post('/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 31 }], target: { kind: 'NEW', housingId: small.id }, vaccinate: false })).status).toBe(409);
    const lot = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 25 }], target: { kind: 'NEW', housingId: small.id }, vaccinate: false });
    // Compléter un lot existant compte aussi les places.
    const more = await c.post('/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 6 }], target: { kind: 'EXISTING', lotId: lot.id }, vaccinate: false });
    expect(more.status).toBe(409);
    expect(more.body.code).toBe('CAPACITY_EXCEEDED');
    // Déplacer un lot vers un bâtiment trop petit est refusé.
    const tiny = await housing(c, 10);
    expect((await c.post(`/rearing-lots/${lot.id}/move`, { date: today, housingId: tiny.id })).status).toBe(409);
    const hs = await c.ok<any[]>('GET', '/housings');
    expect(hs.find((x) => x.id === small.id).occupied).toBe(25);
    expect(hs.find((x) => x.id === small.id).free).toBe(5);
  });

  it('R-L-7 sorties simultanées vers la même poussinière : la capacité tient', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 100 }]);
    const h = await housing(c, 30);
    const res = await Promise.all(Array.from({ length: 4 }, () => c.post('/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 12 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false })));
    expect(res.filter((r) => r.status === 201)).toHaveLength(2);
    expect((await c.ok<any[]>('GET', '/housings')).find((x) => x.id === h.id).occupied).toBe(24);
  });

  it('R-L-8 la vaccination J1 reportée à la sortie reste une tâche ouverte', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 20);
    const vacc = (await c.ok<any[]>('GET', '/vaccinations')).filter((v) => v.lotId === lot.id);
    // Première étape du plan (âge 0 dans le plan de départ) : à faire, non faite.
    const first = vacc.sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
    expect(first).toBeTruthy();
    expect(first.dueOn <= today).toBe(true);
    expect(first.doneOn).toBeNull();
    const tasks = (await c.ok('GET', '/today')).tasks as any[];
    expect(tasks.some((t) => t.kind === 'VACCINATION' && t.id === `VACCINATION:${first.id}`)).toBe(true);
    // Faite plus tard : la tâche est close avec son auteur.
    const done = await c.ok('POST', `/vaccinations/${first.id}/done`, { date: today });
    expect(done.doneOn).toBe(today);
    expect(done.doneBy).toBeTruthy();
  });

  it('R-L-8 la vaccination J1 faite à la sortie est tracée sans tâche ouverte en double', async () => {
    const { c, today } = await sharedFarm();
    const { batches } = await hatchedBatches(c, today, [{ alive: 20 }]);
    const h = await housing(c);
    expect((await c.post('/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 20 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: true })).status).toBe(422);
    const lot = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: batches[0].id, quantity: 20 }], target: { kind: 'NEW', housingId: h.id }, vaccinate: true, vaccineName: 'Newcastle' });
    expect(lot.events.some((e: any) => e.type === 'VACCINATION' && e.detail === 'Newcastle')).toBe(true);
    const vacc = (await c.ok<any[]>('GET', '/vaccinations')).filter((v) => v.lotId === lot.id);
    expect(vacc.filter((v) => v.doneOn === today && v.vaccine === 'Newcastle')).toHaveLength(1);
    expect(vacc.filter((v) => v.doneOn === null && v.dueOn <= today)).toHaveLength(0);
  });
});
