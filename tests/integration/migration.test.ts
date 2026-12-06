import { beforeAll, expect, it } from 'vitest';
import { Pool } from 'pg';
import { TEST_DB, resetDatabase, userOf } from './setup';
import { decodeSync, encodeSync, readBoard } from '@/lib/board-doc';
import * as Y from 'yjs';

// Upgrading a database that already has boards, images and usage totals from before boards were documents.
const { MIGRATIONS, db, usage } = await import('@/lib/server');
const { syncBoard } = await import('@/lib/boards');

beforeAll(async () => {
  await resetDatabase();
  const pool = new Pool({ connectionString: TEST_DB });
  await pool.query('CREATE TABLE schema_version (version int NOT NULL)');
  for (const [i, m] of MIGRATIONS.slice(0, 2).entries()) { await pool.query(m); await pool.query('INSERT INTO schema_version VALUES ($1)', [i + 1]); }
  const data = { id: 'old', name: 'Before', nodes: [{ id: 'a', type: 'card', position: { x: 1, y: 2 }, data: { kind: 'note', title: 'Kept' } }], edges: [] };
  await pool.query('INSERT INTO projects (id, owner, data) VALUES ($1, $2, $3)', ['old', 'me@x.io', data]);
  await pool.query("INSERT INTO images (key, owner, size) VALUES ('k1', 'me@x.io', 5000)");
  await pool.end();
});

it('upgrades in place, keeping boards, sizes and usage', async () => {
  const before = JSON.stringify({ id: 'old', name: 'Before', nodes: [{ id: 'a', type: 'card', position: { x: 1, y: 2 }, data: { kind: 'note', title: 'Kept' } }], edges: [] });
  const pool = await db(); // runs the new migrations
  const row = (await pool.query('SELECT size, doc FROM projects WHERE id = $1', ['old'])).rows[0];
  expect(row.doc).toBeNull();
  expect(Number(row.size)).toBeGreaterThan(before.length - 10); // until converted, the snapshot is what's counted
  expect(await usage('me@x.io')).toBe(Number(row.size) + 5000);
  expect((await pool.query("SELECT uploaded_by FROM images WHERE key = 'k1'")).rows[0].uploaded_by).toBe('me@x.io');
  // First open converts it, and it reads back the same.
  const res = await syncBoard(userOf('me@x.io'), 'old', encodeSync(new Uint8Array([0]), new Uint8Array()));
  const doc = new Y.Doc();
  Y.applyUpdate(doc, decodeSync(new Uint8Array(await res.arrayBuffer())).update);
  expect(readBoard(doc)).toMatchObject({ name: 'Before', nodes: [{ id: 'a', position: { x: 1, y: 2 }, data: { title: 'Kept' } }] });
  const after = (await pool.query('SELECT size, doc FROM projects WHERE id = $1', ['old'])).rows[0];
  expect(Number(after.size)).toBe(after.doc.length);
  expect(await usage('me@x.io')).toBe(Number(after.size) + 5000);
});
