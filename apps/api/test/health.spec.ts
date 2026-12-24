import { describe, expect, it, vi } from 'vitest';
import { addDays, production } from './client';
import { bracketFor, customer, lotOf, paymentMethod, rearingLot, sharedFarm } from './support-business';

vi.setConfig({ testTimeout: 180_000 });

/** Règles R-S (santé) vérifiées par l'API réelle. */
describe('Santé (R-S)', () => {
  it('R-S-1 un décès est rattaché à un lot avec quantité, date et cause', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 40);
    expect((await c.post(`/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 0 })).status).toBe(422);
    expect((await c.post(`/rearing-lots/${lot.id}/deaths`, { quantity: 1 })).status).toBe(422);
    expect((await c.post('/rearing-lots/00000000-0000-4000-8000-000000000000/deaths', { date: today, quantity: 1 })).status).toBe(404);
    const after = await c.ok('POST', `/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 2, cause: 'Coccidiose suspectée' });
    const ev = after.events.find((e: any) => e.type === 'DEATH');
    expect(ev).toMatchObject({ date: today, quantity: 2, detail: 'Coccidiose suspectée' });
    expect(ev.by.id).toBeTruthy();
    expect(after.deaths).toBe(2);
  });

  it('R-S-1 un décès peut viser les reproducteurs ; cause suspectée et confirmée restent distinctes', async () => {
    const { c, today } = await sharedFarm();
    const { group } = await production(c, today, { females: 1 });
    const pool = await c.ok('POST', `/breeder-pools/${group.id}/exits`, { date: today, type: 'DEATH', sex: 'FEMALE', quantity: 1, reason: 'Trouvée morte' });
    expect(pool.females).toBe(0);
    expect(pool.events.find((e: any) => e.type === 'DEATH')).toMatchObject({ date: today, sex: 'FEMALE', quantity: 1, reason: 'Trouvée morte' });
    expect((await c.post(`/breeder-pools/${group.id}/exits`, { date: today, type: 'DEATH', sex: 'FEMALE', quantity: 1 })).status).toBe(409);
    // Épisode sur un lot : soupçon puis diagnostic confirmé, deux champs ; les décès de la période y sont comptés.
    const { lot } = await rearingLot(c, today, 30);
    const ep = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: lot.id }, startedOn: today, symptoms: ['Diarrhée'], suspicion: 'Coccidiose' });
    await c.ok('POST', `/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 3, cause: 'Coccidiose', episodeId: ep.id });
    const closed = await c.ok('POST', `/health/episodes/${ep.id}/close`, { date: today, diagnosis: 'Coccidiose confirmée par le vétérinaire' });
    expect(closed.suspicion).toBe('Coccidiose');
    expect(closed.diagnosis).toBe('Coccidiose confirmée par le vétérinaire');
    expect(closed.deaths).toBe(3);
    expect(closed.target).toMatchObject({ kind: 'LOT', ref: lot.id, label: lot.code });
  });

  it('R-S-2 un traitement a une cible, un produit, une dose saisie et l’origine du conseil obligatoire', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 20);
    const { group } = await production(c, today, { females: 1 });
    const targets = [{ kind: 'LOT', ref: lot.id }, { kind: 'BREEDER_POOL', ref: group.id }];
    for (const target of targets) {
      const ep = await c.ok('POST', '/health/episodes', { target, startedOn: today, symptoms: ['Toux'] });
      const t = { date: today, productName: 'Oxytétracycline', dose: '1 g par litre d’eau', adviceSource: 'VETERINARIAN' };
      expect((await c.post(`/health/episodes/${ep.id}/treatments`, { ...t, adviceSource: undefined })).status).toBe(422);
      expect((await c.post(`/health/episodes/${ep.id}/treatments`, { ...t, dose: undefined })).status).toBe(422);
      expect((await c.post(`/health/episodes/${ep.id}/treatments`, { ...t, dose: '   ' })).status).toBe(422);
      expect((await c.post(`/health/episodes/${ep.id}/treatments`, { ...t, productName: '' })).status).toBe(422);
      expect((await c.post(`/health/episodes/${ep.id}/treatments`, { ...t, adviceSource: 'INTERNET' })).status).toBe(422);
      const saved = await c.ok('POST', `/health/episodes/${ep.id}/treatments`, t);
      expect(saved.target.kind).toBe(target.kind);
      expect(saved.treatments[0]).toMatchObject({ productName: 'Oxytétracycline', dose: '1 g par litre d’eau', adviceSource: 'VETERINARIAN' });
      expect(saved.treatments[0].by.id).toBeTruthy();
    }
  });

  it('R-S-3 l’application ne propose jamais de dose calculée', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 120);
    const ep = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: lot.id }, startedOn: today, symptoms: ['Toux'] });
    const typed = 'Selon notice : 1 sachet / 10 L';
    const saved = await c.ok('POST', `/health/episodes/${ep.id}/treatments`, { date: today, productName: 'Anticoccidien', dose: typed, adviceSource: 'PACKAGE_LEAFLET' });
    // La dose est restituée telle que saisie, jamais recalculée selon l'effectif ou le poids.
    expect(saved.treatments[0].dose).toBe(typed);
    const read = await c.ok('GET', `/health/episodes/${ep.id}`);
    expect(read.treatments[0].dose).toBe(typed);
    const keys = JSON.stringify(read) + JSON.stringify(await c.ok('GET', `/rearing-lots/${lot.id}`));
    expect(keys).not.toMatch(/"(suggested|computed|recommended|calculated)\w*"\s*:/i);
    expect(keys).not.toMatch(/"\w*dosePer\w*"\s*:/i);
    // Aucune route de calcul de dose.
    expect((await c.get('/health/dose')).status).toBe(404);
  });

  it('R-S-5 signes graves sur un épisode → alerte « appeler un vétérinaire »', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 50);
    const mild = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: lot.id }, startedOn: today, symptoms: ['Plumes ébouriffées'] });
    expect(mild.severe).toBe(false);
    const severe = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: lot.id }, startedOn: today, symptoms: ['Torticolis'] });
    expect(severe.severe).toBe(true);
    const alerts = await c.ok<any[]>('GET', '/alerts');
    const a = alerts.find((x) => x.id === `HEALTH_SEVERE:${severe.id}`);
    expect(a).toBeTruthy();
    expect(a.severity).toBe('CRITICAL');
    expect(a.title).toMatch(/vétérinaire/);
    expect(alerts.some((x) => x.id === `HEALTH_SEVERE:${mild.id}`)).toBe(false);
    expect((await c.ok('GET', '/today')).urgent.some((x: any) => x.id === a.id)).toBe(true);
  });

  it('R-S-5 mortalité du jour > 3 % d’un lot → alerte ; à 3 % ou sur plusieurs jours, non', async () => {
    const { c, today } = await sharedFarm();
    const { lot } = await rearingLot(c, today, 100);
    await c.ok('POST', `/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 3 });
    expect((await lotOf(c, lot.id)).healthAlert).toBe(false);
    expect((await c.ok<any[]>('GET', '/alerts')).some((x) => x.id === `MORTALITY:${lot.id}`)).toBe(false);
    await c.ok('POST', `/rearing-lots/${lot.id}/deaths`, { date: today, quantity: 1 });
    expect((await lotOf(c, lot.id)).healthAlert).toBe(true);
    const alert = (await c.ok<any[]>('GET', '/alerts')).find((x) => x.id === `MORTALITY:${lot.id}`);
    expect(alert).toBeTruthy();
    // Morts étalées : 3 hier puis 2 aujourd'hui sur 100 → la mortalité du jour reste sous le seuil.
    const { lot: other } = await rearingLot(c, today, 100);
    await c.ok('POST', `/rearing-lots/${other.id}/deaths`, { date: addDays(today, -1), quantity: 3 });
    await c.ok('POST', `/rearing-lots/${other.id}/deaths`, { date: today, quantity: 2 });
    expect((await lotOf(c, other.id)).healthAlert).toBe(false);
  });

  it('R-S-6 un produit à délai d’attente bloque la vente du lot traité pendant ce délai', async () => {
    const { c, today } = await sharedFarm();
    const method = await paymentMethod(c);
    const treated = await rearingLot(c, today, 30);
    const clean = await rearingLot(c, today, 30);
    const ep = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: treated.lot.id }, startedOn: today, symptoms: ['Toux'] });
    await c.ok('POST', `/health/episodes/${ep.id}/treatments`, { date: today, productName: 'Antibiotique', dose: '1 g/L', adviceSource: 'VETERINARIAN', durationDays: 3, withdrawalDays: 5 });
    const sale = (lotId: string, breedId: string, date = today) => c.post('/quick-sales', { date, breedId, product: 'BIRD', ageBracketId: null, quantity: 2, unitPriceMinor: 1000, methodId: method.id, lotId });
    const blocked = await sale(treated.lot.id, treated.breed.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.detail).toMatch(/délai d’attente/);
    expect((await lotOf(c, treated.lot.id)).current).toBe(30);
    // Commande à livrer pendant le délai sur ce lot : refusée aussi.
    const br = await bracketFor(c, 1);
    const cust = await customer(c, 'Client pressé');
    const order = await c.post('/orders', { customerId: cust.id, wantedOn: today, lines: [{ breedId: treated.breed.id, product: 'BIRD', ageBracketId: br.id, sex: 'MIXED', quantity: 2, unitPriceMinor: 1500 }] });
    expect(order.status).toBe(409);
    expect(order.body.detail).toMatch(/délai d’attente/);
    // Un lot non traité se vend normalement ; le lot traité aussi, une fois le délai passé (dernier jour de traitement J+2, puis 5 jours).
    expect((await sale(clean.lot.id, clean.breed.id)).status).toBe(201);
    expect((await sale(treated.lot.id, treated.breed.id, addDays(today, 6))).status).toBe(409);
    expect((await sale(treated.lot.id, treated.breed.id, addDays(today, 7))).status).toBe(201);
  });

  it('R-S-6 un traitement sans délai d’attente ne bloque pas la vente', async () => {
    const { c, today } = await sharedFarm();
    const method = await paymentMethod(c);
    const { lot, breed } = await rearingLot(c, today, 10);
    const ep = await c.ok('POST', '/health/episodes', { target: { kind: 'LOT', ref: lot.id }, startedOn: today, symptoms: ['Toux'] });
    await c.ok('POST', `/health/episodes/${ep.id}/treatments`, { date: today, productName: 'Vitamines', dose: '1 ml/L', adviceSource: 'PACKAGE_LEAFLET', withdrawalDays: 0 });
    expect((await c.post('/quick-sales', { date: today, breedId: breed.id, product: 'BIRD', ageBracketId: null, quantity: 1, unitPriceMinor: 1000, methodId: method.id, lotId: lot.id })).status).toBe(201);
  });
});
