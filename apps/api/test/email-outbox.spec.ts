import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, inject } from 'vitest';
import { loadConfig, resetConfigForTests } from '../src/config';
import { Clock } from '../src/core/clock';
import { PrismaService } from '../src/core/prisma.service';
import { EmailOutboxService } from '../src/modules/email/application/email-outbox.service';
import { EmailOutboxWorker } from '../src/modules/email/application/email-outbox.worker';
import { decryptEmailPayload } from '../src/modules/email/infrastructure/email-payload-crypto';
import { FakeEmailProvider } from './fakes/fake-email.provider';

const configKeys = [
  'DATABASE_URL',
  'NODE_ENV',
  'JWT_SECRET',
  'RESEND_API_KEY',
  'EMAIL_FROM',
  'EMAIL_OUTBOX_ENCRYPTION_KEY',
  'PUBLIC_APP_URL',
] as const;
const savedEnvironment = new Map<string, string | undefined>();
const fixedNow = new Date('2026-12-13T12:00:00.000Z');

let prisma: PrismaService;
let clock: Clock;
let outbox: EmailOutboxService;
let emailCounter = 0;

async function createInvitation() {
  const farm = await prisma.farm.create({
    data: {
      name: 'Ferme de test',
      countryCode: 'SN',
      currencyCode: 'XOF',
      locale: 'fr-SN',
      timezone: 'Africa/Dakar',
      defaultLanguage: 'fr',
      settings: {},
    },
  });
  return prisma.invitation.create({
    data: {
      farmId: farm.id,
      tokenHash: randomUUID(),
      role: 'VIEWER',
      expiresAt: new Date(fixedNow.getTime() + 72 * 60 * 60 * 1000),
    },
  });
}

async function enqueueInvitation() {
  const invitation = await createInvitation();
  const email = `invite-${emailCounter++}@example.com`;
  const id = await prisma.tx((db) => outbox.enqueue(db, {
    kind: 'INVITATION',
    invitationId: invitation.id,
    to: email,
    farmName: 'Ferme de test',
    roleLabel: 'Lecteur',
    link: 'https://example.test/invitations/secret-token',
  }));
  return { id, email };
}

async function enqueuePasswordResetRequest(email: string) {
  return prisma.tx((db) => outbox.enqueue(db, { kind: 'PASSWORD_RESET_REQUEST', email }));
}

function createWorker(provider = new FakeEmailProvider()) {
  return { provider, worker: new EmailOutboxWorker(prisma, outbox, provider, clock) };
}

describe('boîte d’envoi e-mail', () => {
  beforeAll(async () => {
    for (const key of configKeys) savedEnvironment.set(key, process.env[key]);
    Object.assign(process.env, {
      DATABASE_URL: inject('databaseUrl'),
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-de-test-tres-long-0123456789',
      RESEND_API_KEY: 're_test_placeholder',
      EMAIL_FROM: 'tests@example.com',
      EMAIL_OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      PUBLIC_APP_URL: 'http://localhost:4200',
    });
    resetConfigForTests();
    prisma = new PrismaService();
    await prisma.$connect();
    loadConfig();
    clock = new Clock();
    clock.freeze(fixedNow);
    outbox = new EmailOutboxService(loadConfig().EMAIL_OUTBOX_ENCRYPTION_KEY, clock);
  });

  beforeEach(async () => {
    await prisma.emailOutbox.deleteMany();
    await prisma.passwordReset.deleteMany();
    clock.freeze(fixedNow);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    for (const key of configKeys) {
      const value = savedEnvironment.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetConfigForTests();
  });

  it('stores a normalized reset request as an encrypted pending payload', async () => {
    const email = 'Awa.Example@Example.com';
    const id = await enqueuePasswordResetRequest(email);
    const row = await prisma.emailOutbox.findUniqueOrThrow({ where: { id } });

    expect(row).toMatchObject({ kind: 'PASSWORD_RESET_REQUEST', status: 'PENDING', attempts: 0 });
    expect(row.encryptedPayload).toBeTruthy();
    expect(row.encryptedPayload).not.toContain(email);
    expect(decryptEmailPayload({
      ciphertext: row.encryptedPayload!,
      iv: row.payloadIv!,
      authTag: row.payloadAuthTag!,
    }, loadConfig().EMAIL_OUTBOX_ENCRYPTION_KEY)).toEqual({ email: 'awa.example@example.com' });
  });

  it('sends an invitation once and erases its encrypted payload after acceptance', async () => {
    const { id, email } = await enqueueInvitation();
    const { provider, worker } = createWorker();

    expect(await worker.runOnce()).toBe(1);
    expect(provider.messages).toHaveLength(1);
    expect(provider.messages[0]).toMatchObject({
      to: email,
      subject: 'Invitation à rejoindre Ferme de test sur GuetteGui',
    });
    expect(provider.messages[0]!.text).toContain('https://example.test/invitations/secret-token');
    expect(provider.idempotencyKeys).toEqual([id]);
    expect(await prisma.emailOutbox.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'SENT',
      encryptedPayload: null,
      payloadIv: null,
      payloadAuthTag: null,
    });
  });

  it('retries failed invitations with backoff and retains their encrypted link after five attempts', async () => {
    const { id } = await enqueueInvitation();
    const provider = new FakeEmailProvider();
    provider.failWith = new Error('private recipient@example.com token-secret');
    const { worker } = createWorker(provider);
    const delays = [30_000, 60_000, 120_000, 240_000];

    for (let attempt = 1; attempt <= 5; attempt++) {
      const attemptedAt = clock.now();
      expect(await worker.runOnce()).toBe(1);
      const row = await prisma.emailOutbox.findUniqueOrThrow({ where: { id } });
      expect(row.attempts).toBe(attempt);
      expect(row.lastError).toBe('EMAIL_PROVIDER_FAILURE');
      expect(row.lastError).not.toContain('recipient@example.com');

      if (attempt < 5) {
        expect(row.status).toBe('PENDING');
        expect(row.nextAttemptAt).toEqual(new Date(attemptedAt.getTime() + delays[attempt - 1]!));
        clock.freeze(row.nextAttemptAt);
      } else {
        expect(row.status).toBe('FAILED');
        expect(row.encryptedPayload).toBeTruthy();
      }
    }
  });

  it('converts reset requests without exposing account existence and sends only for a known account', async () => {
    const email = `reset-${emailCounter++}@example.com`;
    const user = await prisma.user.create({
      data: { fullName: 'Test User', email, passwordHash: 'not-used-in-this-test' },
    });
    const knownId = await enqueuePasswordResetRequest(email);
    const unknownId = await enqueuePasswordResetRequest(`unknown-${emailCounter++}@example.com`);
    const { provider, worker } = createWorker();

    expect(await worker.runOnce()).toBe(2);
    const converted = await prisma.emailOutbox.findUniqueOrThrow({ where: { id: knownId } });
    const completed = await prisma.emailOutbox.findUniqueOrThrow({ where: { id: unknownId } });
    expect(converted).toMatchObject({ kind: 'PASSWORD_RESET', status: 'PENDING', attempts: 0 });
    expect(completed).toMatchObject({
      kind: 'PASSWORD_RESET_REQUEST',
      status: 'COMPLETED',
      encryptedPayload: null,
      payloadIv: null,
      payloadAuthTag: null,
    });
    expect(provider.messages).toHaveLength(0);

    expect(await worker.runOnce()).toBe(1);
    expect(provider.messages).toHaveLength(1);
    expect(provider.messages[0]!.to).toBe(email);
    const link = provider.messages[0]!.text.match(/https?:\/\/\S+/)?.[0];
    expect(link).toBeTruthy();
    expect(new URL(link!).pathname).toBe('/reinitialiser-mot-de-passe');
    const token = new URL(link!).searchParams.get('token');
    expect(token).toBeTruthy();
    const reset = await prisma.passwordReset.findFirstOrThrow({ where: { userId: user.id } });
    expect(reset.tokenHash).toBe(createHash('sha256').update(token!).digest('hex'));
    expect(reset.tokenHash).not.toBe(token);
    expect(reset.expiresAt).toEqual(new Date(fixedNow.getTime() + 30 * 60_000));
    expect(await prisma.emailOutbox.findUniqueOrThrow({ where: { id: knownId } })).toMatchObject({
      status: 'SENT',
      encryptedPayload: null,
    });
  });

  it('erases a reset payload after the fifth failed delivery', async () => {
    const email = `reset-fail-${emailCounter++}@example.com`;
    const user = await prisma.user.create({
      data: { fullName: 'Test User', email, passwordHash: 'not-used-in-this-test' },
    });
    const id = await enqueuePasswordResetRequest(email);
    const provider = new FakeEmailProvider();
    provider.failWith = new Error('private recipient@example.com token-secret');
    const { worker } = createWorker(provider);

    await worker.runOnce();
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect(await worker.runOnce()).toBe(1);
      const row = await prisma.emailOutbox.findUniqueOrThrow({ where: { id } });
      if (attempt < 5) {
        clock.freeze(row.nextAttemptAt);
      } else {
        expect(row).toMatchObject({
          kind: 'PASSWORD_RESET',
          status: 'FAILED',
          encryptedPayload: null,
          payloadIv: null,
          payloadAuthTag: null,
        });
      }
    }
    expect(await prisma.passwordReset.count({ where: { userId: user.id } })).toBe(1);
  });

  it('reclaims an expired processing lock and concurrent runs send a row only once', async () => {
    const { id } = await enqueueInvitation();
    await prisma.emailOutbox.update({
      where: { id },
      data: { status: 'PROCESSING', lockedUntil: new Date(fixedNow.getTime() - 1_000), attempts: 1 },
    });
    const { provider, worker } = createWorker();

    await Promise.all([worker.runOnce(), worker.runOnce()]);

    expect(provider.messages).toHaveLength(1);
    expect(provider.idempotencyKeys).toEqual([id]);
    expect(await prisma.emailOutbox.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'SENT',
      attempts: 2,
    });
  });
});
