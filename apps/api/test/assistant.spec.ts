import { randomUUID } from 'node:crypto';
import { Client as PgClient } from 'pg';
import { describe, expect, inject, it } from 'vitest';
import { addMember, Client } from './client';
import { sharedFarm } from './support-business';

const audio = Buffer.alloc(200, 1).toString('base64');

describe('Assistant : écoute et voix', () => {
  it('se déclare allumé dans le profil quand le serveur l’active', async () => {
    const { c } = await sharedFarm();
    expect((await c.get('/me')).body.assistant).toBe(true);
  });

  it('annonce les langues du service vocal, sans détail interne', async () => {
    const { c } = await sharedFarm();
    expect((await c.get('/assistant/voice')).body).toEqual({ listens: ['fr', 'wo'], speaks: ['wo'] });
  });

  it('transcrit et parle pour tout membre, y compris en consultation seule', async () => {
    const { c } = await sharedFarm();
    const viewer = await addMember(c, 'VIEWER');
    expect(await viewer.c.post('/assistant/transcriptions', { language: 'wo', audio })).toMatchObject({ status: 200, body: { text: 'entendu en wo' } });
    expect(await viewer.c.post('/assistant/speech', { language: 'wo', text: 'Jërëjëf' })).toMatchObject({ status: 200, body: { audio: 'UklGRg==' } });
  });

  it('refuse un son illisible, une langue inconnue et un visiteur sans session', async () => {
    const { c } = await sharedFarm();
    expect((await c.post('/assistant/transcriptions', { language: 'wo', audio: 'pas du son !'.repeat(20) })).status).toBe(422);
    expect((await c.post('/assistant/transcriptions', { language: 'xx', audio })).status).toBe(422);
    expect((await new Client().post('/assistant/transcriptions', { language: 'wo', audio })).status).toBe(401);
  });

  it('ne garde ni le son ni le texte en base', async () => {
    const { c } = await sharedFarm();
    const key = randomUUID();
    expect((await c.post('/assistant/transcriptions', { language: 'fr', audio }, { 'idempotency-key': key })).status).toBe(200);
    const db = new PgClient({ connectionString: inject('databaseUrl') });
    await db.connect();
    const { rowCount } = await db.query('select 1 from idempotency_keys where key = $1', [key]);
    await db.end();
    expect(rowCount).toBe(0);
  });

  it('une panne du modèle devient une erreur lisible, sans trace interne', async () => {
    const { c } = await sharedFarm();
    const r = await c.post('/assistant/speech', { language: 'wo', text: 'panne' });
    expect(r).toMatchObject({ status: 503, body: { code: 'SERVICE_UNAVAILABLE' } });
    expect(JSON.stringify(r.body)).not.toContain('trace interne');
  });
});
