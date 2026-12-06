import { Pool } from 'pg';

/**
 * Integration tests run against a real PostgreSQL. TEST_DATABASE_URL names a database the tests may wipe;
 * every test file starts from an empty schema and the app's own migrations.
 */
export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://flow@127.0.0.1:5433/flow_test';
process.env.DATABASE_URL = TEST_DB;

export async function resetDatabase() {
  const pool = new Pool({ connectionString: TEST_DB });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await pool.end();
  const g = globalThis as { pool?: Pool; ready?: unknown };
  await g.pool?.end().catch(() => {});
  g.pool = undefined; g.ready = undefined;
}

export const userOf = (email: string) => ({ id: email, name: email.split('@')[0], email });
