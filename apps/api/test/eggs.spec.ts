import { describe, expect, it } from 'vitest';
import { addDays, production } from './client';
import { collect, collection, load, newIncubator, sharedFarm } from './support-production';

/** Élevage neuf avec un chargement de `qty` œufs fait il y a `daysAgo` jours (œufs pondus la veille). */
async function batchLoaded(daysAgo: number, qty = 10) {
  const f = await sharedFarm();
  const { breed, group } = await production(f.c, f.today);
  const loadOn = addDays(f.today, -daysAgo);
  const col = await collect(f.c, group.id, addDays(loadOn, -1), qty + 5);
  const inc = await newIncubator(f.c, 100);
  const batch = await load(f.c, inc.id, breed.id, loadOn, [{ collectionId: col.id, quantity: qty }]);
  return { ...f, breed, group, inc, batch, loadOn };
}

describe('Stock d’œufs', () => {
  it('R-P-5 disponible = aptes − Σ sorties (consommation, perte, chargement)', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const day = addDays(today, -2);
    const col = await collect(c, group.id, day, 20, 2);
    expect(col.usable).toBe(18);
    expect(col.available).toBe(18);

    await c.ok('POST', '/egg-exits', { date: today, type: 'HOUSEHOLD', items: [{ collectionId: col.id, quantity: 3 }], reason: 'Repas' });
    await c.ok('POST', '/egg-exits', { date: today, type: 'LOSS', items: [{ collectionId: col.id, quantity: 2 }] });
    const inc = await newIncubator(c);
    await load(c, inc.id, breed.id, today, [{ collectionId: col.id, quantity: 5 }]);

    const after = await collection(c, col.id, day);
    expect(after.usable).toBe(18);
    expect(after.available).toBe(18 - 3 - 2 - 5);

    // Le détail du lot d'œufs retrace chaque sortie : aptes − Σ mouvements = disponible.
    const lot = await c.ok('GET', `/egg-lots/${col.lotId}`);
    const out = lot.movements.reduce((a: number, m: any) => a + m.quantity, 0);
    expect(out).toBe(10);
    expect(lot.usable - out).toBe(lot.available);

    // Une sortie plus grande que le disponible est refusée et ne change rien (R-P-9).
    const refused = await c.post('/egg-exits', { date: today, type: 'LOSS', items: [{ collectionId: col.id, quantity: 9 }] });
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('INSUFFICIENT_AVAILABLE');
    expect((await collection(c, col.id, day)).available).toBe(8);

    // Corriger la ponte recalcule le disponible sans oublier les sorties déjà faites.
    const fixed = await collect(c, group.id, day, 22, 2);
    expect(fixed.id).toBe(col.id);
    expect(fixed.available).toBe(20 - 10);
  });
});

describe('Retraits et clôture d’un chargement', () => {
  it('R-E-2 un retrait a une quantité > 0, un motif et un jour d’incubation (date − J0)', async () => {
    const { c, today, batch, loadOn } = await batchLoaded(9);
    // Quantité nulle ou motif absent : refusé, rien n'est retiré.
    expect((await c.post(`/batches/${batch.id}/removals`, { date: today, quantity: 0, reason: 'CRACKED' })).status).toBe(422);
    expect((await c.post(`/batches/${batch.id}/removals`, { date: today, quantity: 1 })).status).toBe(422);
    expect((await c.post(`/batches/${batch.id}/removals`, { date: today, quantity: 1, reason: 'PAS_UN_MOTIF' })).status).toBe(422);
    expect((await c.ok('GET', `/batches/${batch.id}`)).removed).toBe(0);

    // Le jour d'incubation vient de la date du retrait : J9 aujourd'hui, J4 pour un retrait daté de J0 + 4.
    await c.ok('POST', `/batches/${batch.id}/removals`, { date: today, quantity: 2, reason: 'CRACKED', note: 'Fêlés en retournant' });
    await c.ok('POST', `/batches/${batch.id}/removals`, { date: addDays(loadOn, 4), quantity: 1, reason: 'CONTAMINATED' });
    const b = await c.ok('GET', `/batches/${batch.id}`);
    expect(b.removals.map((r: any) => [r.day, r.quantity, r.reason])).toEqual([[9, 2, 'CRACKED'], [4, 1, 'CONTAMINATED']]);
    expect(b.removals.every((r: any) => r.by?.id)).toBe(true);
    expect(b.removed).toBe(3);
    expect(b.present).toBe(7);
  });

  it('R-E-4 « non fécondé » après J10 est accepté (le retrait est enregistré avec son jour)', async () => {
    // Le signalement « probablement une mort embryonnaire précoce » n'a ni champ ni alerte dans l'API :
    // seule l'acceptation est vérifiable ici (voir le rapport de couverture).
    const { c, today, batch } = await batchLoaded(15);
    const r = await c.post(`/batches/${batch.id}/removals`, { date: today, quantity: 2, reason: 'INFERTILE' });
    expect(r.status).toBe(201);
    const b = await c.ok('GET', `/batches/${batch.id}`);
    expect(b.removals).toEqual([expect.objectContaining({ day: 15, quantity: 2, reason: 'INFERTILE' })]);
    expect(b.present).toBe(8);
  });

  it('R-E-7 un chargement clos est en lecture seule', async () => {
    const { c, today, batch } = await batchLoaded(25);
    const closed = await c.ok('POST', `/batches/${batch.id}/close`, { date: today, breakdown: [{ reason: 'INFERTILE', quantity: 6 }, { reason: 'DEAD_IN_SHELL', quantity: 4 }] });
    expect(closed.status).toBe('CLOSED');
    expect(closed.closedOn).toBe(today);

    const attempts = [
      c.post(`/batches/${batch.id}/removals`, { date: today, quantity: 1, reason: 'CRACKED' }),
      c.post(`/batches/${batch.id}/candlings`, { date: today, examined: 0, fertile: 0, clear: 0, dead: 0, doubtful: 0 }),
      c.post(`/batches/${batch.id}/hatches`, { date: today, alive: 1, weak: 0, deadAtHatch: 0 }),
      c.post(`/batches/${batch.id}/close`, { date: today, breakdown: [] }),
    ];
    for (const r of await Promise.all(attempts)) {
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('BATCH_CLOSED');
    }
    const after = await c.ok('GET', `/batches/${batch.id}`);
    expect(after.meta.version).toBe(closed.meta.version);
    expect([after.loaded, after.removed, after.hatched, after.present]).toEqual([10, 10, 0, 0]);
    expect(after.closeBreakdown).toEqual(closed.closeBreakdown);
  });
});
