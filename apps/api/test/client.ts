import { randomUUID } from 'node:crypto';
import { inject } from 'vitest';

/** Client HTTP des tests : jeton, clé d'idempotence automatique sur les POST, erreurs lisibles. */
export interface Res<T = any> { status: number; body: T; headers: Headers }

export class Client {
  token = '';
  cookie = '';
  constructor(readonly base = inject('apiBase')) {}

  async req<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res<T>> {
    const h: Record<string, string> = { 'content-type': 'application/json', ...headers };
    if (this.token) h['authorization'] = `Bearer ${this.token}`;
    if (this.cookie) h['cookie'] = this.cookie;
    if (method === 'POST' && !('idempotency-key' in h) && !('Idempotency-Key' in h)) h['idempotency-key'] = randomUUID();
    const r = await fetch(this.base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.getSetCookie?.() ?? [];
    const rt = set.find((c) => c.startsWith('gg_rt='));
    if (rt) this.cookie = rt.split(';')[0]!;
    const text = await r.text();
    let json: any = text;
    try { json = text ? JSON.parse(text) : null; } catch { /* texte brut */ }
    return { status: r.status, body: json as T, headers: r.headers };
  }
  get<T = any>(p: string, h?: Record<string, string>) { return this.req<T>('GET', p, undefined, h); }
  post<T = any>(p: string, b?: unknown, h?: Record<string, string>) { return this.req<T>('POST', p, b ?? {}, h); }
  patch<T = any>(p: string, b?: unknown, h?: Record<string, string>) { return this.req<T>('PATCH', p, b, h); }

  /** Comme req mais échoue avec le corps de l'erreur si le statut n'est pas 2xx. */
  async ok<T = any>(method: 'GET' | 'POST' | 'PATCH', p: string, b?: unknown, h?: Record<string, string>): Promise<T> {
    const r = await this.req<T>(method, p, method === 'GET' ? undefined : (b ?? {}), h);
    if (r.status >= 300) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  }
}

export const addDays = (d: string, k: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };

let seq = 0;
export const uniqueEmail = (p = 'u') => `${p}-${Date.now()}-${seq++}-${Math.random().toString(36).slice(2, 6)}@test.sn`;

/** Crée un élevage neuf (pays SN par défaut) et renvoie un client connecté en ADMIN. */
export async function newFarm(opts: { countryCode?: string; fullName?: string } = {}) {
  const c = new Client();
  const email = uniqueEmail('admin');
  const r = await c.ok<{ accessToken: string }>('POST', '/auth/register', { farmName: 'Ferme test', fullName: opts.fullName ?? 'Awa Test', identifier: email, password: 'motdepasse1', countryCode: opts.countryCode ?? 'SN', acceptTerms: true });
  c.token = r.accessToken;
  const me = await c.ok<{ today: string; farm: { id: string } }>('GET', '/me');
  return { c, email, password: 'motdepasse1', today: me.today, me };
}

/** Invite un membre avec un rôle et renvoie son client connecté. */
export async function addMember(admin: Client, role: 'ADMIN' | 'MANAGER' | 'VIEWER', fullName = 'Membre Test') {
  const inv = await admin.ok<{ link: string | null; token?: string }>('POST', '/invitations', { role });
  const token = inv.token ?? inv.link!.split('/').pop()!;
  const m = new Client();
  const email = uniqueEmail(role.toLowerCase());
  const r = await m.ok<{ accessToken: string }>('POST', '/invitations/accept', { token, fullName, identifier: email, password: 'motdepasse1' });
  m.token = r.accessToken;
  return { c: m, email };
}

/** Prépare la production minimale : race, groupe (1 coq + n poules), ramassages. */
export async function production(c: Client, today: string, opts: { females?: number } = {}) {
  const breed = await c.ok('POST', '/breeds', { name: `Race ${seq++}`, shortCode: `R${seq}`, params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } });
  const group = await c.ok('POST', '/groups', { code: `G${seq++}`, name: 'Groupe 1', breedId: breed.id });
  const animals: any[] = [];
  for (const sex of ['MALE', ...Array(opts.females ?? 4).fill('FEMALE')]) {
    const a = await c.ok('POST', '/animals', { sex, breedId: breed.id, origin: 'INITIAL_IMPORT', hatchedOn: addDays(today, -300) });
    await c.ok('POST', `/groups/${group.id}/assign`, { animalId: a.id, from: addDays(today, -60) });
    animals.push(a);
  }
  return { breed, group, animals };
}
