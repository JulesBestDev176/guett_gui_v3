import type { ErrorCode, Problem, Role } from '@guettgui/contracts';
import { localDateOf, type LocalDate } from '@guettgui/domain';
import type { ZodType } from 'zod';
import { clearDb, loadDb, newId, saveDb, type Audit, type Db } from './db';
import { seedDb } from './seed';
import { Views } from './views';

export class ApiProblem extends Error {
  constructor(readonly status: number, readonly code: ErrorCode, detail?: string, readonly errors?: Problem['errors']) {
    super(detail ?? code);
  }
}

export interface MockRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  headers: Record<string, string | null>;
}

export interface Ctx {
  req: MockRequest;
  params: Record<string, string>;
  userId: string;
  role: Role;
  db: Db;
  v: Views;
  today: LocalDate;
  now: string;
  /** Colonnes d'audit pour une création ou une mise à jour par l'utilisateur courant. */
  stamp(): Audit;
  touch(row: Audit): void;
  log(entityType: string, entityId: string, summary: string, route: string | null, action?: 'CREATE' | 'UPDATE' | 'ACTION', reason?: string | null, changes?: Array<{ field: string; before: unknown; after: unknown }>): void;
  parse<T>(schema: ZodType<T>): T;
  write(): void;
  admin(): void;
  seq(name: string): number;
}

const PAGED_COLLECTIONS = new Set([
  '/activity', '/batches', '/customers', '/egg-lots', '/expenses', '/health/episodes',
  '/historical-hatches', '/orders', '/rearing-lots', '/stock-items', '/vaccinations',
]);

type Handler = (ctx: Ctx) => unknown;
interface Route { method: string; pattern: RegExp; keys: string[]; handler: Handler; access: 'public' | 'read' | 'write' | 'admin' }

export class Router {
  readonly routes: Route[] = [];
  private add(method: string, path: string, access: Route['access'], handler: Handler) {
    const keys: string[] = [];
    const pattern = new RegExp('^' + path.replace(/:([a-zA-Z]+)/g, (_, k: string) => { keys.push(k); return '([^/]+)'; }) + '$');
    this.routes.push({ method, pattern, keys, handler, access });
  }
  get(path: string, handler: Handler) { this.add('GET', path, 'read', handler); }
  post(path: string, handler: Handler, access: Route['access'] = 'write') { this.add('POST', path, access, handler); }
  patch(path: string, handler: Handler, access: Route['access'] = 'write') { this.add('PATCH', path, access, handler); }
  delete(path: string, handler: Handler, access: Route['access'] = 'write') { this.add('DELETE', path, access, handler); }
  public(method: 'GET' | 'POST', path: string, handler: Handler) { this.add(method, path, 'public', handler); }
}

/** Serveur simulé du mode démo : mêmes routes, mêmes codes d'erreur que l'API NestJS. */
export class MockServer {
  db: Db;
  v: Views;
  readonly router = new Router();
  /** Jetons d'accès simulés → utilisateur. */
  private readonly sessions = new Map<string, string>();

  constructor(private readonly clock: () => Date = () => new Date()) {
    this.db = loadDb() ?? seedDb(this.today());
    this.v = new Views(this.db, () => this.today());
    saveDb(this.db);
  }

  today(): LocalDate {
    return localDateOf(this.clock(), this.db?.farm.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  }

  reset(): void {
    clearDb();
    this.db = seedDb(this.today());
    this.v = new Views(this.db, () => this.today());
    saveDb(this.db);
  }

  openSession(userId: string): string {
    const token = `demo.${newId()}`;
    this.sessions.set(token, userId);
    sessionStorage.setItem(`gg.demo.session.${token}`, userId);
    return token;
  }

  closeSession(token: string | null): void {
    if (!token) return;
    this.sessions.delete(token);
    sessionStorage.removeItem(`gg.demo.session.${token}`);
  }

  private userOf(token: string | null): string | null {
    if (!token) return null;
    return this.sessions.get(token) ?? sessionStorage.getItem(`gg.demo.session.${token}`);
  }

  handle(req: MockRequest): { status: number; body: unknown; headers?: Record<string, string> } {
    const route = this.router.routes.find((r) => r.method === req.method && r.pattern.test(req.path));
    if (!route) return this.problem(new ApiProblem(404, 'NOT_FOUND', `Route inconnue : ${req.method} ${req.path}`));
    const m = route.pattern.exec(req.path)!;
    const params: Record<string, string> = {};
    route.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1] ?? '')));

    const token = req.headers['authorization']?.replace(/^Bearer /, '') ?? null;
    const userId = this.userOf(token);
    let role: Role = 'VIEWER';
    if (route.access !== 'public') {
      if (!userId) return this.problem(new ApiProblem(401, 'UNAUTHENTICATED', 'Session expirée'));
      const mem = this.db.memberships.find((x) => x.userId === userId);
      if (!mem || mem.status !== 'ACTIVE') return this.problem(new ApiProblem(401, 'UNAUTHENTICATED', 'Accès retiré'));
      role = mem.role;
      if ((route.access === 'write' && role === 'VIEWER') || (route.access === 'admin' && role !== 'ADMIN')) {
        return this.problem(new ApiProblem(403, 'FORBIDDEN', 'Action non autorisée pour votre rôle'));
      }
      if (route.access !== 'read' && !this.v.subscription().writable && !/^\/(demo\/reset|members\/[^/]+\/disable)$/.test(req.path)) {
        return this.problem(new ApiProblem(402, 'SUBSCRIPTION_INACTIVE', 'Votre abonnement est terminé : renouvelez-le pour continuer à saisir'));
      }
    }

    const idemKey = req.method === 'POST' ? req.headers['idempotency-key'] : null;
    if (req.method === 'POST' && route.access !== 'public' && !idemKey) {
      return this.problem(new ApiProblem(400, 'VALIDATION_FAILED', 'En-tête Idempotency-Key manquant'));
    }
    if (idemKey) {
      const prev = this.db.idempotency.find((x) => x.key === `${userId}:${idemKey}`);
      if (prev) return { status: prev.status, body: prev.body };
    }

    const now = this.clock().toISOString();
    const snapshot = JSON.stringify(this.db);
    const ctx: Ctx = {
      req, params, userId: userId ?? '', role, db: this.db, v: this.v, today: this.today(), now,
      stamp: () => ({ createdAt: now, createdBy: userId ?? 'system', updatedAt: now, updatedBy: userId ?? 'system', version: 1 }),
      touch: (row) => { row.updatedAt = now; row.updatedBy = userId ?? 'system'; row.version += 1; },
      log: (entityType, entityId, summary, routePath, action = 'CREATE', reason = null, changes = []) =>
        this.db.audit.push({ id: newId(), at: now, actorId: userId ?? 'system', entityType, entityId, action, summary, reason, changes, route: routePath }),
      parse: (schema) => {
        const r = schema.safeParse(req.body);
        if (!r.success) throw new ApiProblem(422, 'VALIDATION_FAILED', 'Données invalides', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
        return r.data;
      },
      write: () => { if (role === 'VIEWER') throw new ApiProblem(403, 'FORBIDDEN'); },
      admin: () => { if (role !== 'ADMIN') throw new ApiProblem(403, 'FORBIDDEN'); },
      seq: (name) => (this.db.seq[name] = (this.db.seq[name] ?? 0) + 1),
    };
    try {
      const ifMatch = req.headers['if-match'];
      if (ifMatch && req.method === 'PATCH') ctx.params['__ifMatch'] = ifMatch;
      const body = route.handler(ctx);
      const paged = PAGED_COLLECTIONS.has(req.path) || /^\/customers\/[^/]+\/orders$/.test(req.path);
      if (paged && req.method === 'GET' && req.query.has('page') && Array.isArray(body)) {
        const pageText = req.query.get('page') ?? '';
        const page = Number(pageText);
        const size = Number(req.query.get('pageSize') ?? 20);
        if (!/^\d+$/.test(pageText) || !Number.isSafeInteger(page) || page < 1 || page > 100000
            || !Number.isInteger(size) || size < 1 || size > 100) {
          throw new ApiProblem(422, 'VALIDATION_FAILED', 'Paramètres de pagination invalides.');
        }
        const { items, total } = paginate(body, req.query);
        return { status: 200, body: { items, hasNext: total > page * size } };
      }
      const status = req.method === 'POST' ? 201 : 200;
      if (idemKey) this.db.idempotency.push({ key: `${userId}:${idemKey}`, status, body, at: now });
      if (req.method !== 'GET') saveDb(this.db);
      return { status, body: body ?? null };
    } catch (e) {
      // Transaction annulée : on restaure l'état d'avant la requête.
      Object.assign(this.db, JSON.parse(snapshot));
      return this.problem(e);
    }
  }

  private problem(e: unknown): { status: number; body: Problem } {
    if (e instanceof ApiProblem) {
      return { status: e.status, body: { type: `https://guettgui.app/errors/${e.code}`, title: e.code, status: e.status, code: e.code, detail: e.message, errors: e.errors } };
    }
    const incidentId = newId().slice(0, 8);
    console.error('[mock-api]', incidentId, e);
    return { status: 500, body: { type: 'about:blank', title: 'INTERNAL', status: 500, code: 'VALIDATION_FAILED', detail: 'Erreur inattendue', incidentId } };
  }
}

export function versionCheck(ctx: Ctx, row: Audit): void {
  const expected = ctx.params['__ifMatch'];
  if (expected && expected.replace(/"/g, '') !== String(row.version)) {
    throw new ApiProblem(412, 'VERSION_CONFLICT', 'Quelqu’un a modifié cette fiche entre-temps');
  }
}

export function notFound(what = 'Élément'): never {
  throw new ApiProblem(404, 'NOT_FOUND', `${what} introuvable`);
}

export function paginate<T>(items: T[], q: URLSearchParams) {
  const page = Math.max(1, Number(q.get('page') ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(q.get('pageSize') ?? 50)));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}
