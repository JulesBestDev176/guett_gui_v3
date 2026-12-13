import { addDays, type Client, newFarm, production } from './client';

/**
 * Aides des tests métier (lots, ventes, argent, santé) : chaînes de préparation reprises de
 * apps/web-e2e/src-api/seed.ts. Toutes les dates sont relatives au « aujourd'hui » de l'élevage.
 */

let n = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Élevage neuf, en attendant si l'inscription est limitée (10 par minute et par adresse) :
 * les tests qui lisent des totaux de l'élevage en ont besoin d'un à eux.
 */
export async function freshFarm(): Promise<Awaited<ReturnType<typeof newFarm>>> {
  for (let i = 0; ; i++) {
    try {
      return await newFarm();
    } catch (e) {
      if (!String(e).includes('429') || i > 30) throw e;
      await sleep(5_000);
    }
  }
}

let shared: ReturnType<typeof freshFarm> | undefined;
/** Élevage partagé par les tests d'un fichier dont les vérifications ne portent que sur leurs propres objets. */
export function sharedFarm() {
  shared ??= freshFarm();
  return shared;
}

export interface HatchedSetup {
  breed: any;
  group: any;
  incubator: any;
  batches: any[];
}

/**
 * Race + groupe + couvée(s) éclose(s). Chaque entrée de `hatches` produit un chargement :
 * `hatchOffset` = jour d'éclosion relatif à aujourd'hui (≤ 0), `alive` = poussins vivants.
 */
export async function hatchedBatches(c: Client, today: string, hatches: Array<{ hatchOffset?: number; alive: number; eggs?: number }>): Promise<HatchedSetup> {
  const { breed, group } = await production(c, today);
  const incubator = await c.ok('POST', '/incubators', { name: `Couveuse ${n++}`, type: 'AUTOMATIC', capacity: 1000, turnsPerDay: 3 });
  const batches: any[] = [];
  const used = new Set<string>();
  for (const h of hatches) {
    const hatchOn = addDays(today, h.hatchOffset ?? -1);
    const eggs = h.eggs ?? Math.max(h.alive + 10, 20);
    const loadOn = addDays(hatchOn, -21);
    // Une collecte par groupe et par jour : chaque chargement a la sienne, ramassée la veille ou avant.
    let colOn = addDays(loadOn, -1);
    while (used.has(colOn)) colOn = addDays(colOn, -1);
    used.add(colOn);
    const col = await c.ok('POST', '/egg-collections', { date: colOn, groupId: group.id, collected: eggs, damaged: 0 });
    const batch = await c.ok('POST', `/incubators/${incubator.id}/batches`, { date: loadOn, breedId: breed.id, sources: [{ collectionId: col.id, quantity: eggs }] });
    await c.ok('POST', `/batches/${batch.id}/candlings`, { date: addDays(loadOn, 7), examined: eggs, fertile: eggs, clear: 0, dead: 0, doubtful: 0 });
    await c.ok('POST', `/batches/${batch.id}/hatches`, { date: hatchOn, alive: h.alive, weak: 0, deadAtHatch: eggs - h.alive });
    batches.push(batch);
  }
  return { breed, group, incubator, batches };
}

export async function housing(c: Client, capacity = 1000, kind: 'BROODER' | 'GROWER' = 'BROODER') {
  return c.ok('POST', '/housings', { name: `Poussinière ${n++}`, kind, capacity });
}

/** Lot d'élevage neuf de `qty` poussins (sortie le jour même, sans vaccin). */
export async function rearingLot(c: Client, today: string, qty = 50, opts: { alive?: number; capacity?: number } = {}) {
  const s = await hatchedBatches(c, today, [{ alive: opts.alive ?? qty }]);
  const h = await housing(c, opts.capacity ?? 1000);
  const lot = await c.ok('POST', '/transfers', { date: today, sources: [{ batchId: s.batches[0].id, quantity: qty }], target: { kind: 'NEW', housingId: h.id }, vaccinate: false });
  return { ...s, housing: h, lot };
}

/** Tranche d'âge qui contient `ageDays`. */
export async function bracketFor(c: Client, ageDays: number) {
  const brackets = await c.ok<any[]>('GET', '/age-brackets');
  return brackets.find((b) => b.minDays <= ageDays && (b.maxDays === null || b.maxDays >= ageDays))!;
}

export async function paymentMethod(c: Client) {
  const methods = await c.ok<any[]>('GET', '/payment-methods');
  return methods.find((m) => m.active && !m.requiresReference) ?? methods[0];
}

export async function customer(c: Client, name = 'Fatou Cliente') {
  return c.ok('POST', '/customers', { name });
}

export const lotOf = (c: Client, id: string) => c.ok('GET', `/rearing-lots/${id}`);
