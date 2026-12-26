import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Request } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { CleanupService } from '../src/core/cleanup.service';
import { clientIp } from '../src/core/client-ip';
import { requestId, requestLog } from '../src/core/request-log';
import { Client, newFarm, production } from './client';
import { connectTestDatabase } from './support-database';

const DAY = 86_400_000;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

describe('Sécurité', () => {
  let db: Awaited<ReturnType<typeof connectTestDatabase>>;
  beforeAll(async () => { db = await connectTestDatabase(); });
  afterAll(() => db.close());

  describe('SEC-5 limite de débit par personne', () => {
    const seen = (ip: string, announced?: string) => clientIp({ ip, headers: { 'cf-connecting-ip': announced } } as unknown as Request);

    it('lit la vraie adresse derrière le tunnel, sans croire l’en-tête venu d’Internet', () => {
      expect(seen('10.0.1.3', '41.82.10.20')).toBe('41.82.10.20');
      expect(seen('::ffff:172.18.0.4', '2001:db8::1')).toBe('2001:db8::1');
      expect(seen('41.82.10.20', '1.2.3.4'), 'demande directe').toBe('41.82.10.20');
      expect(seen('10.0.1.3', 'pas une adresse')).toBe('10.0.1.3');
      expect(seen('10.0.1.3')).toBe('10.0.1.3');
    });

    const left = async (c: Client, path: string, ip: string) => Number((await c.get(path, { 'cf-connecting-ip': ip })).headers.get('x-ratelimit-remaining'));

    it('ne fait pas payer un visiteur pour un autre', async () => {
      const guest = new Client();
      const first = await left(guest, '/market/config', '41.82.10.21');
      expect(await left(guest, '/market/config', '41.82.10.21')).toBe(first - 1);
      expect(await left(guest, '/market/config', '41.82.10.22')).toBe(first);
    });

    it('compte chaque utilisateur à part, même derrière la même adresse', async () => {
      const [a, b] = [await newFarm(), await newFarm()];
      const before = await left(a.c, '/breeds', '41.82.10.23');
      await left(b.c, '/breeds', '41.82.10.23');
      await left(b.c, '/breeds', '41.82.10.23');
      expect(await left(a.c, '/breeds', '41.82.10.23')).toBe(before - 1);
      // Changer d'adresse ne remet pas le compteur à zéro.
      expect(await left(a.c, '/breeds', '41.82.10.24')).toBe(before - 2);
    });

    it('un faux jeton compte sur l’adresse', async () => {
      const cheat = async (token: string) => { const c = new Client(); c.token = token; return Number((await c.get('/breeds', { 'cf-connecting-ip': '41.82.10.25' })).headers.get('x-ratelimit-remaining')); };
      expect(await cheat('faux-1')).toBe((await cheat('faux-2')) + 1);
    });
  });

  it('les journaux ne gardent ni jeton, ni en-tête, ni adresse, ni recherche', () => {
    const headers = { 'x-advertiser-token': 'jeton-annonceur', authorization: 'Bearer secret', 'cf-connecting-ip': '41.82.10.20', 'user-agent': 'Mozilla' };
    const line = requestLog({ id: 'r1', method: 'GET', url: `/api/v1/invitations/${'j'.repeat(43)}?q=secret`, headers });
    expect(line).toEqual({ id: 'r1', method: 'GET', path: '/api/v1/invitations/…', userAgent: 'Mozilla' });
    const req = { headers: { 'x-request-id': 'x'.repeat(500) } };
    expect(requestId(req)).toHaveLength(64);
    expect(requestId(req), 'le même partout').toBe(req.headers['x-request-id']);
  });

  it('SEC-11 un jeton volé puis rejoué ferme toute la session', async () => {
    const { c } = await newFarm();
    const stolen = c.cookie;
    expect((await c.post('/auth/refresh')).status).toBe(200);
    const replay = () => { const thief = new Client(); thief.cookie = stolen; return thief.post('/auth/refresh'); };

    // Deux onglets qui se croisent : le second est refusé, la session reste ouverte.
    expect((await replay()).status).toBe(401);
    expect((await c.post('/auth/refresh')).status).toBe(200);

    const tokenHash = sha256(decodeURIComponent(stolen.split('=')[1]!));
    await db.prisma.refreshToken.update({ where: { tokenHash }, data: { revokedAt: new Date(Date.now() - 60_000) } });
    expect((await replay()).status).toBe(401);
    expect((await c.post('/auth/refresh')).status, 'la session volée est fermée').toBe(401);
  });

  it('SEC-6 des essais lancés en même temps comptent tous', async () => {
    const { email, password } = await newFarm();
    const guess = () => new Client().post('/auth/login', { identifier: email, password: 'mauvais-mot-de-passe' });
    await Promise.all(Array.from({ length: 6 }, guess));
    expect((await db.prisma.user.findUniqueOrThrow({ where: { email } })).failedLogins).toBeGreaterThanOrEqual(5);
    expect((await new Client().post('/auth/login', { identifier: email, password })).status).toBe(429);
  });

  it('efface les lignes techniques périmées, et elles seules', async () => {
    const { email } = await newFarm();
    const { id: userId } = await db.prisma.user.findUniqueOrThrow({ where: { email } });
    const now = Date.now();
    const at = (days: number) => new Date(now + days * DAY);
    const session = (days: number) => db.prisma.refreshToken.create({ data: { userId, familyId: randomUUID(), tokenHash: randomUUID(), expiresAt: at(days) } });
    const answer = (key: string, days: number) => db.prisma.idempotencyKey.create({ data: { userId, key, requestHash: 'x', statusCode: 200, createdAt: at(days) } });
    const [old, recent] = [await session(-8), await session(-1)];
    await answer('vieille', -31);
    await answer('récente', -29);

    await new CleanupService(db.prisma, { now: () => new Date(now) } as never).run();

    const kept = (await db.prisma.refreshToken.findMany({ where: { userId } })).map((r) => r.id);
    expect(kept).toContain(recent.id);
    expect(kept).not.toContain(old.id);
    expect((await db.prisma.idempotencyKey.findMany({ where: { userId, requestHash: 'x' } })).map((r) => r.key)).toEqual(['récente']);
  });

  it('note une sortie de reproducteurs des deux sexes', async () => {
    const { c, today } = await newFarm();
    const { group } = await production(c, today, { males: 2, females: 4 });
    const pool = await c.ok('POST', `/breeder-pools/${group.id}/exits`, { date: today, type: 'SALE', sex: 'MIXED', quantity: 3 });
    expect(pool).toMatchObject({ males: 0, females: 3 });
  });

  it('sert une petite version des photos pour les listes', async () => {
    const data = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#0b3d2a' } }).webp().toBuffer();
    const { id } = await db.prisma.adPhoto.create({ data: { phone: '+221770000000', mime: 'image/webp', data: new Uint8Array(data) } });
    const get = async (query: string) => { const r = await fetch(`${inject('apiBase')}/market/photos/${id}${query}`); return { cache: r.headers.get('cache-control'), ...(await sharp(Buffer.from(await r.arrayBuffer())).metadata()) }; };
    expect(await get('?size=small')).toMatchObject({ width: 480, height: 360, format: 'webp', cache: expect.stringContaining('immutable') });
    expect((await get('')).width).toBe(1200);
    expect((await fetch(`${inject('apiBase')}/market/photos/${randomUUID()}?size=small`)).status).toBe(404);
  });
});
