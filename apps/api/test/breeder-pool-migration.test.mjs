import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';

const migration = await readFile(new URL('../prisma/migrations/20261216020000_align_breeder_pool_enums/migration.sql', import.meta.url), 'utf8');
let container;
let client;

before(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine').start();
  client = new pg.Client({ connectionString: container.getConnectionUri() });
  await client.connect();
});

after(async () => {
  await client?.end();
  await container?.stop();
});

async function schema(name) {
  await client.query(`CREATE SCHEMA "${name}"; SET search_path TO "${name}"`);
}

async function types() {
  await client.query(`
    CREATE TYPE "BreederPoolStatus" AS ENUM ('ACTIVE', 'CLOSED');
    CREATE TYPE "BreederPoolEventType" AS ENUM ('ADD', 'REMOVE');
    CREATE TYPE "Sex" AS ENUM ('MALE', 'FEMALE');
  `);
}

test('la migration accepte une base historique sans tables de reproducteurs', async () => {
  await schema('empty_schema');
  try {
    await assert.doesNotReject(client.query(migration));
  } finally {
    await client.query('ROLLBACK');
  }
});

test('la migration convertit les deux tables et préserve leurs données et leur valeur par défaut', async () => {
  await schema('complete_schema');
  await types();
  await client.query(`
    CREATE TABLE breeder_pools (status text NOT NULL DEFAULT 'ACTIVE');
    CREATE TABLE breeder_pool_events (type text NOT NULL, sex text);
    INSERT INTO breeder_pools VALUES ('CLOSED');
    INSERT INTO breeder_pool_events VALUES ('ADD', 'FEMALE'), ('REMOVE', NULL);
  `);
  await client.query(migration);
  assert.deepEqual((await client.query('SELECT status::text FROM breeder_pools')).rows, [{ status: 'CLOSED' }]);
  assert.deepEqual((await client.query('SELECT type::text, sex::text FROM breeder_pool_events ORDER BY type::text')).rows, [
    { type: 'ADD', sex: 'FEMALE' }, { type: 'REMOVE', sex: null },
  ]);
  assert.deepEqual((await client.query('INSERT INTO breeder_pools DEFAULT VALUES RETURNING status::text')).rows, [{ status: 'ACTIVE' }]);
  assert.deepEqual((await client.query(`
    SELECT table_name, column_name, udt_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name IN ('breeder_pools', 'breeder_pool_events')
    ORDER BY table_name, column_name
  `)).rows, [
    { table_name: 'breeder_pool_events', column_name: 'sex', udt_name: 'Sex' },
    { table_name: 'breeder_pool_events', column_name: 'type', udt_name: 'BreederPoolEventType' },
    { table_name: 'breeder_pools', column_name: 'status', udt_name: 'BreederPoolStatus' },
  ]);
});

test('une valeur invalide annule toutes les conversions et préserve les données', async () => {
  await schema('invalid_value');
  await types();
  await client.query(`
    CREATE TABLE breeder_pools (status text NOT NULL DEFAULT 'ACTIVE');
    CREATE TABLE breeder_pool_events (type text NOT NULL, sex text);
    INSERT INTO breeder_pools VALUES ('CLOSED');
    INSERT INTO breeder_pool_events VALUES ('INVALID', 'FEMALE');
  `);
  await assert.rejects(client.query(migration));
  await client.query('ROLLBACK');
  assert.deepEqual((await client.query('SELECT status FROM breeder_pools')).rows, [{ status: 'CLOSED' }]);
  assert.deepEqual((await client.query('SELECT type, sex FROM breeder_pool_events')).rows, [{ type: 'INVALID', sex: 'FEMALE' }]);
  assert.deepEqual((await client.query(`
    SELECT udt_name, column_default FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'breeder_pools' AND column_name = 'status'
  `)).rows, [{ udt_name: 'text', column_default: "'ACTIVE'::text" }]);
});

for (const table of ['breeder_pools', 'breeder_pool_events']) {
  test(`la migration refuse un schéma partiel contenant uniquement ${table}`, async () => {
    await schema(`partial_${table}`);
    await types();
    await client.query(table === 'breeder_pools'
      ? "CREATE TABLE breeder_pools (status text NOT NULL DEFAULT 'ACTIVE')"
      : 'CREATE TABLE breeder_pool_events (type text NOT NULL, sex text)');
    await assert.rejects(client.query(migration), /Schéma incomplet/);
    await client.query('ROLLBACK');
  });
}