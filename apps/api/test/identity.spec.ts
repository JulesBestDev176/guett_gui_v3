import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';
import { decryptEmailPayload } from '../src/modules/email/infrastructure/email-payload-crypto';
import { addMember, Client, newFarm } from './client';
import { connectTestDatabase } from './support-database';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

interface InvitationResponse {
  id: string;
  role: 'ADMIN' | 'MANAGER' | 'VIEWER';
  link: string | null;
  emailStatus: 'NOT_REQUESTED' | 'PENDING' | 'SENT' | 'FAILED';
}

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
    const inv = await c.ok<InvitationResponse>('POST', '/invitations', { role: 'VIEWER' });
    expect(inv.emailStatus).toBe('NOT_REQUESTED');
    if (!inv.link) throw new Error('Une invitation manuelle doit fournir son lien');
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

  it('conserve les sept profils pays pris en charge', async () => {
    const countries = await new Client().ok<Array<{ countryCode: string }>>('GET', '/countries');
    expect(countries.map((country) => country.countryCode).sort()).toEqual(['BF', 'CI', 'CM', 'FR', 'GN', 'ML', 'SN']);
  });

  it('R-M-3 met en file l’invitation e-mail et ne révèle son lien qu’après un échec', async () => {
    const database = await connectTestDatabase();
    try {
      const { c } = await newFarm();
      const inv = await c.ok<InvitationResponse>('POST', '/invitations', {
        role: 'MANAGER',
        email: '  Awa.Example@Example.com  ',
      });
      expect(inv.emailStatus).toBe('PENDING');
      expect(inv.link).toContain('/invitation/');

      const outbox = await database.prisma.emailOutbox.findFirstOrThrow({
        where: { invitationId: inv.id },
      });
      if (!outbox.encryptedPayload || !outbox.payloadIv || !outbox.payloadAuthTag) {
        throw new Error('Le payload d’invitation doit être chiffré');
      }
      const payload = decryptEmailPayload<{ to: string; link: string }>(
        {
          ciphertext: outbox.encryptedPayload,
          iv: outbox.payloadIv,
          authTag: outbox.payloadAuthTag,
        },
        loadConfig().EMAIL_OUTBOX_ENCRYPTION_KEY,
      );
      expect(payload.to).toBe('awa.example@example.com');
      expect(payload.link).toBe(inv.link);

      const pending = await c.ok<InvitationResponse[]>('GET', '/invitations');
      expect(pending.find((item) => item.id === inv.id)).toMatchObject({
        emailStatus: 'PENDING',
        link: null,
      });

      await database.prisma.emailOutbox.update({
        where: { id: outbox.id },
        data: { status: 'FAILED' },
      });
      const failed = await c.ok<InvitationResponse[]>('GET', '/invitations');
      expect(failed.find((item) => item.id === inv.id)).toMatchObject({
        emailStatus: 'FAILED',
        link: payload.link,
      });

      const token = new URL(payload.link).pathname.split('/').pop();
      const accepted = await new Client().post('/invitations/accept', {
        token,
        fullName: 'Invité test',
        identifier: `invite-${Date.now()}@test.sn`,
        password: 'motdepasse1',
      });
      expect(accepted.status).toBe(201);
      const used = await c.ok<InvitationResponse[]>('GET', '/invitations');
      expect(used.find((item) => item.id === inv.id)).toMatchObject({ emailStatus: 'FAILED', link: null });

      const expiredInvite = await c.ok<InvitationResponse>('POST', '/invitations', {
        role: 'VIEWER',
        email: 'expired@example.com',
      });
      await database.prisma.invitation.update({
        where: { id: expiredInvite.id },
        data: { expiresAt: new Date(Date.now() - 1_000) },
      });
      const expiredOutbox = await database.prisma.emailOutbox.findFirstOrThrow({
        where: { invitationId: expiredInvite.id },
      });
      await database.prisma.emailOutbox.update({
        where: { id: expiredOutbox.id },
        data: { status: 'FAILED' },
      });
      const expired = await c.ok<InvitationResponse[]>('GET', '/invitations');
      expect(expired.find((item) => item.id === expiredInvite.id)).toMatchObject({
        emailStatus: 'FAILED',
        link: null,
      });

      const { c: manager } = await addMember(c, 'MANAGER');
      expect((await manager.get('/invitations')).status).toBe(403);
    } finally {
      await database.close();
    }
  });

  it('SEC-4 demande une réinitialisation sans révéler si le compte existe', async () => {
    const database = await connectTestDatabase();
    try {
      const { c, email } = await newFarm();
      const resetsBefore = await database.prisma.passwordReset.count();
      const unknownEmail = 'absent@example.com';
      const known = await c.post<{ sent: true }>('/auth/forgot-password', { email: `  ${email.toUpperCase()}  ` });
      const unknown = await c.post<{ sent: true }>('/auth/forgot-password', { email: '  ABSENT@EXAMPLE.COM  ' });
      expect(known.status).toBe(200);
      expect(unknown).toMatchObject({ status: known.status, body: known.body });

      const outboxRows = await database.prisma.emailOutbox.findMany({
        where: { kind: 'PASSWORD_RESET_REQUEST' },
        orderBy: { createdAt: 'asc' },
      });
      expect(outboxRows).toHaveLength(2);
      expect(outboxRows.every((row) => row.status === 'PENDING')).toBe(true);
      expect(await database.prisma.passwordReset.count()).toBe(resetsBefore);
      const recipients = outboxRows.map((outbox) => {
        if (!outbox.encryptedPayload || !outbox.payloadIv || !outbox.payloadAuthTag) {
          throw new Error('La demande doit être chiffrée');
        }
        return decryptEmailPayload<{ email: string }>(
          { ciphertext: outbox.encryptedPayload, iv: outbox.payloadIv, authTag: outbox.payloadAuthTag },
          loadConfig().EMAIL_OUTBOX_ENCRYPTION_KEY,
        ).email;
      });
      expect(recipients.sort()).toEqual([email, unknownEmail].sort());
    } finally {
      await database.close();
    }
  });

  it('SEC-4 consomme une seule fois le jeton et révoque les sessions ouvertes', async () => {
    const database = await connectTestDatabase();
    try {
      const { c, email } = await newFarm();
      const token = 'reset-token-with-enough-entropy-123456789';
      await database.prisma.passwordReset.create({
        data: {
          userId: (await database.prisma.user.findUniqueOrThrow({ where: { email } })).id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
      const expiredToken = 'expired-reset-token-with-enough-entropy';
      await database.prisma.passwordReset.create({
        data: {
          userId: (await database.prisma.user.findUniqueOrThrow({ where: { email } })).id,
          tokenHash: hashToken(expiredToken),
          expiresAt: new Date(Date.now() - 1_000),
        },
      });
      const expiredBody = { token: expiredToken, password: 'motdepasse2' };
      expect((await c.post('/auth/reset-password', expiredBody, { 'idempotency-key': '' })).status).toBe(400);
      expect((await c.post('/auth/reset-password', expiredBody, { 'idempotency-key': 'password-reset-expired' })).status).toBe(410);

      const resetBody = { token, password: 'motdepasse2' };
      const idempotencyHeaders = { 'idempotency-key': 'password-reset-success' };
      const reset = await c.post('/auth/reset-password', resetBody, idempotencyHeaders);
      expect(reset.status).toBe(200);
      expect((await c.post('/auth/reset-password', { token, password: 'motdepasse3' }, { 'idempotency-key': 'password-reset-reuse' })).status).toBe(410);
      expect((await c.post('/auth/reset-password', resetBody, idempotencyHeaders)).status).toBe(200);
      expect((await c.post('/auth/reset-password', { token, password: 'motdepasse3' }, idempotencyHeaders)).status).toBe(409);
      expect((await c.post('/auth/refresh')).status).toBe(401);
      expect((await new Client().post('/auth/login', { identifier: email, password: 'motdepasse1' })).status).toBe(401);
      expect((await new Client().post('/auth/login', { identifier: email, password: 'motdepasse2' })).status).toBe(200);
    } finally {
      await database.close();
    }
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
