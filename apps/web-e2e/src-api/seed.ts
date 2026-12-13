import { randomUUID } from 'node:crypto';

/** Prépare par l'API un élevage avec de la production (race, groupe, ponte, couvée, lot, prix, client). */
const BASE = process.env['API_URL'] ?? 'http://localhost:3000/api/v1';

export interface Seeded { email: string; password: string; lotId: string; batchId: string; customerId: string; incubatorId: string; groupId: string; animalId: string; breedId: string }

export async function seedFarm(): Promise<Seeded> {
  let token = '';
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (token) headers['authorization'] = `Bearer ${token}`;
    if (method === 'POST') headers['idempotency-key'] = randomUUID();
    const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
    return json as T;
  };
  const add = (d: string, k: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const email = `seed-${Date.now()}@test.sn`;
  const password = 'motdepasse1';
  token = (await call<{ accessToken: string }>('POST', '/auth/register', { farmName: 'Ferme Données', fullName: 'Moussa Données', identifier: email, password, countryCode: 'SN', acceptTerms: true })).accessToken;
  const T = (await call<{ today: string }>('GET', '/me')).today;
  const breed = await call<{ id: string }>('POST', '/breeds', { name: 'Race test', shortCode: 'RT', params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } });
  const group = await call<{ id: string }>('POST', '/groups', { code: 'G1', name: 'Groupe 1', breedId: breed.id });
  let animalId = '';
  for (const sex of ['MALE', 'FEMALE', 'FEMALE', 'FEMALE']) {
    const a = await call<{ id: string }>('POST', '/animals', { sex, breedId: breed.id, origin: 'INITIAL_IMPORT', hatchedOn: add(T, -300) });
    animalId ||= a.id;
    await call('POST', `/groups/${group.id}/assign`, { animalId: a.id, from: add(T, -60) });
  }
  const c1 = await call<{ id: string }>('POST', '/egg-collections', { date: add(T, -23), groupId: group.id, collected: 100, damaged: 0 });
  await call('POST', '/egg-collections', { date: add(T, -2), groupId: group.id, collected: 40, damaged: 1 });
  await call('POST', '/egg-collections', { date: add(T, -1), groupId: group.id, collected: 60, damaged: 0 });
  const inc = await call<{ id: string }>('POST', '/incubators', { name: 'Couveuse 1', type: 'AUTOMATIC', capacity: 200, turnsPerDay: 3 });
  const batch = await call<{ id: string }>('POST', `/incubators/${inc.id}/batches`, { date: add(T, -22), breedId: breed.id, sources: [{ collectionId: c1.id, quantity: 100 }] });
  await call('POST', `/batches/${batch.id}/candlings`, { date: add(T, -15), examined: 100, fertile: 90, clear: 10, dead: 0, doubtful: 0 });
  await call('POST', `/batches/${batch.id}/hatches`, { date: add(T, -1), alive: 80, weak: 0, deadAtHatch: 10 });
  const housing = await call<{ id: string }>('POST', '/housings', { name: 'Poussinière', kind: 'BROODER', capacity: 500 });
  await call('POST', '/transfers', { date: T, sources: [{ batchId: batch.id, quantity: 70 }], target: { kind: 'NEW', housingId: housing.id }, vaccinate: false });
  const lot = (await call<Array<{ id: string }>>('GET', '/rearing-lots'))[0]!;
  const brackets = await call<Array<{ id: string; minDays: number; maxDays: number | null }>>('GET', '/age-brackets');
  const br = brackets.find((b) => b.minDays <= 1 && (b.maxDays === null || b.maxDays >= 1))!;
  await call('POST', '/prices', { breedId: breed.id, product: 'BIRD', ageBracketId: br.id, sex: 'MIXED', unitPriceMinor: 1500, validFrom: add(T, -10) });
  await call('POST', '/prices', { breedId: null, product: 'TABLE_EGG', ageBracketId: null, sex: 'MIXED', unitPriceMinor: 100, validFrom: add(T, -30) });
  const cust = await call<{ id: string }>('POST', '/customers', { name: 'Fatou Cliente', phone: '77 123 45 67', zone: 'Thiès' });
  return { email, password, lotId: lot.id, batchId: batch.id, customerId: cust.id, incubatorId: inc.id, groupId: group.id, animalId, breedId: breed.id };
}
