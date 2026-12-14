import { describe, expect, it } from 'vitest';
import { addDays, addMember, production } from './client';
import { collect, collection, load, loadRaw, newIncubator, sharedFarm } from './support-production';

describe('Chargements', () => {
  it('R-P-6 une collecte du jour fécondable est proposée au chargement', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const collectionToday = await collect(c, group.id, today, 10);
    const incubator = await newIncubator(c, 20);

    const proposal = await c.ok<{ rows: Array<{ collectionId: string; date: string; ageDays: number; available: number }> }>(
      'GET',
      `/incubators/${incubator.id}/load-proposal?breedId=${breed.id}`,
    );

    expect(proposal.rows).toContainEqual(expect.objectContaining({
      collectionId: collectionToday.id,
      date: today,
      ageDays: 0,
      available: 10,
    }));
  });

  it('R-I-6 un chargement garde ses origines (collecte, lot, quantité, âge à l’entrée) et Σ origines = chargés', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const old = await collect(c, group.id, addDays(today, -3), 10);
    const fresh = await collect(c, group.id, addDays(today, -1), 8);
    const inc = await newIncubator(c, 50);

    const b = await load(c, inc.id, breed.id, today, [{ collectionId: old.id, quantity: 6 }, { collectionId: fresh.id, quantity: 4 }]);
    expect(b.loaded).toBe(10);
    expect(b.sources.reduce((a: number, s: any) => a + s.quantity, 0)).toBe(b.loaded);
    const byId = new Map(b.sources.map((s: any) => [s.collectionId, s]));
    expect(byId.get(old.id)).toEqual({ collectionId: old.id, collectionDate: addDays(today, -3), lotCode: old.lotCode, quantity: 6, ageDays: 3 });
    expect(byId.get(fresh.id)).toEqual({ collectionId: fresh.id, collectionDate: addDays(today, -1), lotCode: fresh.lotCode, quantity: 4, ageDays: 1 });

    // Les origines restent lues telles quelles, même après des retraits.
    await c.ok('POST', `/batches/${b.id}/removals`, { date: today, quantity: 3, reason: 'CRACKED' });
    const again = await c.ok('GET', `/batches/${b.id}`);
    expect(again.sources).toEqual(b.sources);
    expect(again.loaded).toBe(10);
  });

  it('R-I-7 remplacement = retrait motivé sur A + nouveau chargement B daté du jour ; A n’est pas modifié', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const colA = await collect(c, group.id, addDays(today, -6), 10);
    const colB = await collect(c, group.id, addDays(today, -1), 10);
    const inc = await newIncubator(c, 10);
    const a = await load(c, inc.id, breed.id, addDays(today, -5), [{ collectionId: colA.id, quantity: 10 }]);

    // Couveuse pleine : il faut d'abord retirer de A pour charger B.
    expect((await loadRaw(c, inc.id, breed.id, today, [{ collectionId: colB.id, quantity: 4 }])).status).toBe(409);
    await c.ok('POST', `/batches/${a.id}/removals`, { date: today, quantity: 4, reason: 'CRACKED', note: 'Remplacement' });
    const b = await load(c, inc.id, breed.id, today, [{ collectionId: colB.id, quantity: 4 }]);

    expect(b.id).not.toBe(a.id);
    expect(b.calendar.loadedOn).toBe(today);
    const a2 = await c.ok('GET', `/batches/${a.id}`);
    expect(a2.calendar).toEqual(a.calendar);
    expect(a2.loaded).toBe(10);
    expect(a2.sources).toEqual(a.sources);
    expect(a2.removals).toEqual([expect.objectContaining({ quantity: 4, reason: 'CRACKED', day: 5 })]);
    expect(a2.present).toBe(6);
    expect((await c.ok('GET', `/incubators/${inc.id}`)).occupied).toBe(10);
  });

  it('R-I-8 après un retrait, les places libres et les œufs valides en stock sont proposés au chargement', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const first = await collect(c, group.id, addDays(today, -4), 10);
    const stock = await collect(c, group.id, addDays(today, -2), 6);
    const inc = await newIncubator(c, 10);
    const b = await load(c, inc.id, breed.id, addDays(today, -3), [{ collectionId: first.id, quantity: 10 }]);
    expect((await c.ok('GET', `/incubators/${inc.id}/load-proposal?breedId=${breed.id}`)).free).toBe(0);

    await c.ok('POST', `/batches/${b.id}/removals`, { date: today, quantity: 3, reason: 'CRACKED' });
    const proposal = await c.ok('GET', `/incubators/${inc.id}/load-proposal?breedId=${breed.id}`);
    expect(proposal.free).toBe(3);
    expect(proposal.rows.find((r: any) => r.collectionId === stock.id)?.proposed).toBe(3);
  });

  // La tâche « compléter la couveuse » (FILL_INCUBATOR) existe dans le contrat mais n'est générée ni par
  // GET /today (module dashboard) ni par le mode démo : à implémenter hors des modules de ce lot.
  it.todo('R-I-8 la tâche « compléter la couveuse » (FILL_INCUBATOR) apparaît dans GET /today après un retrait');

  it('R-I-9 une couveuse ne passe en maintenance que vide, ou avec motif administrateur (journalisé)', async () => {
    const { c, today } = await sharedFarm();
    const { breed, group } = await production(c, today);
    const { c: manager } = await addMember(c, 'MANAGER');
    const col = await collect(c, group.id, addDays(today, -1), 10);

    // Vide : maintenance sans motif, puis retour en service.
    const empty = await newIncubator(c, 20);
    expect((await c.ok('POST', `/incubators/${empty.id}/status`, { status: 'MAINTENANCE' })).status).toBe('MAINTENANCE');
    expect((await c.ok('POST', `/incubators/${empty.id}/status`, { status: 'ACTIVE' })).status).toBe('ACTIVE');

    // Avec des œufs : refusé sans motif, refusé au gérant même avec motif, accepté pour l'administrateur avec motif.
    const full = await newIncubator(c, 20);
    await load(c, full.id, breed.id, today, [{ collectionId: col.id, quantity: 5 }]);
    const noReason = await c.post(`/incubators/${full.id}/status`, { status: 'MAINTENANCE' });
    expect(noReason.status).toBe(409);
    const byManager = await manager.post(`/incubators/${full.id}/status`, { status: 'MAINTENANCE', reason: 'Ventilateur bruyant' });
    expect(byManager.status).toBe(409);
    expect((await c.ok('GET', `/incubators/${full.id}`)).status).toBe('ACTIVE');

    const ok = await c.ok('POST', `/incubators/${full.id}/status`, { status: 'MAINTENANCE', reason: 'Ventilateur bruyant' });
    expect(ok.status).toBe('MAINTENANCE');
    expect(ok.occupied).toBe(5);
    const history = await c.ok<any[]>('GET', `/history/Incubator/${full.id}`);
    expect(history.some((h) => h.reason === 'Ventilateur bruyant' && h.changes.some((x: any) => x.field === 'status' && x.after === 'MAINTENANCE'))).toBe(true);

    // En maintenance, la couveuse n'accepte plus de chargement (R-I-3).
    expect((await loadRaw(c, full.id, breed.id, today, [{ collectionId: col.id, quantity: 1 }])).status).toBe(409);
  });

  it('R-I-10 un chargement est d’une seule race ; une couveuse peut contenir des chargements de races différentes', async () => {
    const { c, today } = await sharedFarm();
    const p1 = await production(c, today);
    const p2 = await production(c, today);
    await c.ok('PATCH', `/breeds/${p2.breed.id}`, { params: { ...p2.breed.params, candlingDay: 9, closeDay: 26 } });
    const col1 = await collect(c, p1.group.id, addDays(today, -1), 10);
    const col2 = await collect(c, p2.group.id, addDays(today, -1), 10);
    const inc = await newIncubator(c, 50);

    // Œufs d'une autre race, seuls ou mélangés : refusé, rien n'est pris du stock.
    const wrong = await loadRaw(c, inc.id, p1.breed.id, today, [{ collectionId: col2.id, quantity: 2 }]);
    expect(wrong.status).toBe(422);
    const mixed = await loadRaw(c, inc.id, p1.breed.id, today, [{ collectionId: col1.id, quantity: 2 }, { collectionId: col2.id, quantity: 2 }]);
    expect(mixed.status).toBe(422);
    expect((await collection(c, col1.id, addDays(today, -1))).available).toBe(10);
    expect((await collection(c, col2.id, addDays(today, -1))).available).toBe(10);
    expect((await c.ok('GET', `/incubators/${inc.id}`)).occupied).toBe(0);

    // Deux chargements de races différentes dans la même couveuse, chacun avec le calendrier de sa race.
    const b1 = await load(c, inc.id, p1.breed.id, today, [{ collectionId: col1.id, quantity: 4 }]);
    const b2 = await load(c, inc.id, p2.breed.id, today, [{ collectionId: col2.id, quantity: 3 }]);
    expect(b1.breedId).toBe(p1.breed.id);
    expect(b2.breedId).toBe(p2.breed.id);
    expect(b1.calendar.candlingOn).toBe(addDays(today, 7));
    expect(b2.calendar.candlingOn).toBe(addDays(today, 9));
    expect(b2.calendar.closeOn).toBe(addDays(today, 26));
    const segments = (await c.ok('GET', `/incubators/${inc.id}`)).segments;
    expect(new Set(segments.map((s: any) => s.breedId))).toEqual(new Set([p1.breed.id, p2.breed.id]));
  });

  it('un chargement daté dans le futur est refusé (422), le stock reste intact', async () => {
    const { c, today } = await sharedFarm();
    const p = await production(c, today);
    const col = await collect(c, p.group.id, addDays(today, -1), 10);
    const inc = await newIncubator(c, 50);
    const r = await loadRaw(c, inc.id, p.breed.id, addDays(today, 1), [{ collectionId: col.id, quantity: 5 }]);
    expect(r.status).toBe(422);
    expect((await load(c, inc.id, p.breed.id, today, [{ collectionId: col.id, quantity: 10 }])).id).toBeTruthy();
  });
});
