import { describe, expect, it } from 'vitest';
import { addMember, Client, newFarm } from './client';

describe('Identité et membres', () => {
  it('l’inscription crée l’élevage et fait de son créateur l’administrateur', async () => {
    const { c, me } = await newFarm();
    expect(me.farm.id).toBeTruthy();
    const members = await c.ok<any[]>('GET', '/members');
    expect(members).toHaveLength(1);
    expect(members[0].role).toBe('ADMIN');
  });

  it('R-M-3 une invitation ne sert qu’une fois et expire', async () => {
    const { c } = await newFarm();
    const inv = await c.ok('POST', '/invitations', { role: 'VIEWER' });
    const token = inv.link.split('/').pop();
    const a = new Client();
    expect((await a.post('/invitations/accept', { token, fullName: 'Un', identifier: `x${Date.now()}@t.sn`, password: 'motdepasse1' })).status).toBe(201);
    const b = await new Client().post('/invitations/accept', { token, fullName: 'Deux', identifier: `y${Date.now()}@t.sn`, password: 'motdepasse1' });
    expect(b.status).toBe(410);
    const infos = await c.ok<any[]>('GET', '/invitations');
    const hours = (Date.parse(infos[0].expiresAt) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71);
    expect(hours).toBeLessThanOrEqual(72);
  });

  it('R-M-1 le dernier administrateur actif ne peut pas perdre son rôle', async () => {
    const { c } = await newFarm();
    const { c: manager } = await addMember(c, 'MANAGER');
    const members = await c.ok<any[]>('GET', '/members');
    const admin = members.find((m) => m.role === 'ADMIN');
    // Personne ne peut changer son propre rôle ; un autre admin ne peut pas retirer le dernier admin.
    expect((await c.patch(`/members/${admin.id}`, { role: 'VIEWER' }, { 'if-match': String(admin.meta?.version ?? 1) })).status).toBeGreaterThanOrEqual(400);
    expect((await manager.patch(`/members/${admin.id}`, { role: 'VIEWER' })).status).toBe(403);
  });

  it('R-M-4 un membre désactivé perd l’accès immédiatement', async () => {
    const { c } = await newFarm();
    const { c: viewer } = await addMember(c, 'VIEWER');
    expect((await viewer.get('/me')).status).toBe(200);
    const m = (await c.ok<any[]>('GET', '/members')).find((x) => x.role === 'VIEWER');
    await c.ok('POST', `/members/${m.id}/disable`);
    expect((await viewer.get('/me')).status).toBe(401);
  });

  it('R-M-2 seul un administrateur invite, désactive ou change un rôle', async () => {
    const { c } = await newFarm();
    const { c: manager } = await addMember(c, 'MANAGER');
    expect((await manager.post('/invitations', { role: 'VIEWER' })).status).toBe(403);
    const m = (await c.ok<any[]>('GET', '/members')).find((x) => x.role === 'MANAGER');
    expect((await manager.post(`/members/${m.id}/disable`)).status).toBe(403);
    expect((await manager.patch(`/members/${m.id}`, { role: 'ADMIN' })).status).toBe(403);
    expect((await manager.patch('/farm', { name: 'Piratée' })).status).toBe(403);
  });

  it('un lecteur ne peut rien saisir (403) et chaque POST exige une clé d’idempotence', async () => {
    const { c } = await newFarm();
    const { c: viewer } = await addMember(c, 'VIEWER');
    expect((await viewer.post('/breeds', { name: 'X', shortCode: 'X' })).status).toBe(403);
    expect((await c.post('/breeds', { name: 'X', shortCode: 'X' }, { 'idempotency-key': '' })).status).toBe(400);
  });

  it('isolation : un élevage ne voit jamais les données d’un autre', async () => {
    const a = await newFarm();
    const b = await newFarm();
    const breed = await a.c.ok('POST', '/breeds', { name: 'Secrète', shortCode: 'SE', params: { candlingDay: 7, hatchStartDay: 21, restHours: 24, closeDay: 23, turningStopDay: 18, maturityDays: 150 } });
    expect((await b.c.ok<any[]>('GET', '/breeds')).some((x) => x.id === breed.id)).toBe(false);
    expect((await b.c.patch(`/breeds/${breed.id}`, { name: 'Volée' })).status).toBe(404);
  });
});
