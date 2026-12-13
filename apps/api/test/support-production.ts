import { addDays, type Client, newFarm } from './client';

/** Aides des tests de production (œufs, couvoir, reproducteurs). */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Élevage neuf, en attendant si l'inscription est limitée (10 par minute et par adresse). */
export async function freshFarm(opts: Parameters<typeof newFarm>[0] = {}): Promise<Awaited<ReturnType<typeof newFarm>>> {
  for (let i = 0; ; i++) {
    try {
      return await newFarm(opts);
    } catch (e) {
      if (!String(e).includes('429') || i > 30) throw e;
      await sleep(5_000);
    }
  }
}

let shared: ReturnType<typeof freshFarm> | undefined;
/** Élevage partagé par les tests d'un fichier qui ne vérifient que leurs propres objets (race, groupe, couveuse). */
export function sharedFarm() {
  shared ??= freshFarm();
  return shared;
}

export const BREED_PARAMS = { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 };

let n = 0;
const code = () => `${Date.now().toString(36).slice(-3).toUpperCase()}${n++}`.slice(-5);

/** Crée une race (paramètres d'incubation donnés ou par défaut des tests). */
export function newBreed(c: Client, params: Partial<typeof BREED_PARAMS> = {}) {
  return c.ok('POST', '/breeds', { name: `Race ${code()}`, shortCode: code(), params: { ...BREED_PARAMS, ...params } });
}

/** Crée un groupe d'une race. */
export function newGroup(c: Client, breedId: string) {
  return c.ok('POST', '/groups', { code: `G${code()}`, name: `Groupe ${code()}`, breedId });
}

/** Crée un animal « déjà là » de la race donnée. */
export function newAnimal(c: Client, breedId: string, sex: 'MALE' | 'FEMALE', today: string) {
  return c.ok('POST', '/animals', { sex, breedId, origin: 'INITIAL_IMPORT', hatchedOn: addDays(today, -300) });
}

/** Affecte un animal à un groupe à partir d'une date. */
export function assign(c: Client, groupId: string, animalId: string, from: string) {
  return c.ok('POST', `/groups/${groupId}/assign`, { animalId, from });
}

/** Saisit la ponte d'un groupe pour un jour. */
export function collect(c: Client, groupId: string, date: string, collected: number, damaged = 0) {
  return c.ok('POST', '/egg-collections', { date, groupId, collected, damaged });
}

/** Retrouve une collecte par id (liste du jour de collecte). */
export async function collection(c: Client, id: string, date: string) {
  const list = await c.ok<any[]>('GET', `/egg-collections?date=${date}`);
  return list.find((x) => x.id === id);
}

/** Crée une couveuse. */
export function newIncubator(c: Client, capacity = 100, type: 'AUTOMATIC' | 'MANUAL' = 'AUTOMATIC') {
  return c.ok('POST', '/incubators', { name: `Couveuse ${code()}`, type, capacity });
}

/** Charge des œufs (requête brute : le test vérifie le statut). */
export function loadRaw(c: Client, incubatorId: string, breedId: string, date: string, sources: Array<{ collectionId: string; quantity: number }>, overrideReason?: string) {
  return c.post(`/incubators/${incubatorId}/batches`, { date, breedId, sources, ...(overrideReason ? { overrideReason } : {}) });
}

/** Charge des œufs et renvoie le chargement (échoue si refusé). */
export function load(c: Client, incubatorId: string, breedId: string, date: string, sources: Array<{ collectionId: string; quantity: number }>) {
  return c.ok('POST', `/incubators/${incubatorId}/batches`, { date, breedId, sources });
}
