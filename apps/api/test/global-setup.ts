import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { spawn, execSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { Server as NetServer } from 'node:net';
import type { TestProject } from 'vitest/node';
import { fakeClamav } from './fakes/clamav';
import { fakeRelayio } from './fakes/relayio';
import { fakeS3 } from './fakes/s3';
import { fakeVoice } from './fakes/voice';

/**
 * Tests d'intégration (C-T, STRATEGIE-DE-TESTS) : PostgreSQL réel dans un conteneur jetable,
 * migrations + données de référence appliquées, puis l'API construite (dist) démarrée en boîte noire.
 */
const API_DIR = join(import.meta.dirname, '..');
const MAIN = join(API_DIR, '../../dist/apps/api/main.js');

let pg: StartedPostgreSqlContainer | undefined;
let api: ChildProcess | undefined;
let voice: Server | undefined;
let relayio: Server | undefined;
let s3: Server | undefined;
let clamav: NetServer | undefined;

const freePort = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });

export async function setup(project: TestProject) {
  if (!existsSync(MAIN)) throw new Error('API non construite : lancer `npx nx build api` avant les tests d’intégration.');
  pg = await new PostgreSqlContainer('postgres:16-alpine').withDatabase('guettgui').withUsername('guettgui').withPassword('guettgui').start();
  const env = {
    ...process.env,
    DATABASE_URL: pg.getConnectionUri(),
    NODE_ENV: 'test' as const,
    RESEND_API_KEY: 're_test_placeholder',
    EMAIL_FROM: 'tests@example.com',
    EMAIL_OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  execSync('npx prisma migrate deploy', { cwd: API_DIR, env, stdio: 'pipe' });
  execSync('npx tsx prisma/seed.ts', { cwd: API_DIR, env, stdio: 'pipe' });
  const port = await freePort();
  const voicePort = await freePort();
  voice = await fakeVoice(voicePort);
  const relayioPort = await freePort();
  relayio = await fakeRelayio(relayioPort);
  const s3Port = await freePort();
  s3 = await fakeS3(s3Port);
  const clamavPort = await freePort();
  clamav = await fakeClamav(clamavPort);
  api = spawn(process.execPath, [MAIN], {
    cwd: API_DIR,
    env: { ...env, PORT: String(port), JWT_SECRET: 'test-secret-de-test-tres-long-0123456789', LOG_LEVEL: 'warn', AUTH_THROTTLE_FACTOR: '100', PLATFORM_ADMINS: 'plateforme@test.sn, +221770000001', VOICE_URL: `http://127.0.0.1:${voicePort}`, RELAYIO_URL: `http://127.0.0.1:${relayioPort}`, RELAYIO_API_KEY: 'relayio_test', RELAYIO_INSTANCE_ID: 'ses_test', S3_ENDPOINT: `http://127.0.0.1:${s3Port}`, S3_BUCKET: 'photos', S3_ACCESS_KEY_ID: 's3_test', S3_SECRET_ACCESS_KEY: 'secret_test', CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: String(clamavPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  api.stdout?.on('data', (d) => (logs += d));
  api.stderr?.on('data', (d) => (logs += d));
  const base = `http://localhost:${port}/api/v1`;
  for (let i = 0; i < 300; i++) {
    try { if ((await fetch(`${base}/ready`)).ok) break; } catch { /* démarrage */ }
    if (api.exitCode !== null) throw new Error(`L’API s’est arrêtée au démarrage :\n${logs.slice(-3000)}`);
    await new Promise((r) => setTimeout(r, 200));
    if (i === 299) throw new Error(`L’API ne répond pas :\n${logs.slice(-3000)}`);
  }
  project.provide('apiBase', base);
  project.provide('relayioUrl', `http://127.0.0.1:${relayioPort}`);
  project.provide('s3Url', `http://127.0.0.1:${s3Port}`);
  project.provide('databaseUrl', pg.getConnectionUri());
}

export async function teardown() {
  api?.kill();
  voice?.close();
  relayio?.close();
  s3?.close();
  clamav?.close();
  await pg?.stop();
}

declare module 'vitest' {
  export interface ProvidedContext { apiBase: string; databaseUrl: string; relayioUrl: string; s3Url: string }
}
