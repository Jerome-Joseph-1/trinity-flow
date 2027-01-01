import { createHash } from 'node:crypto';
import { Pool } from 'pg';
import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';
import { currentUser, type User } from '@/auth';

const g = globalThis as typeof globalThis & { pool?: Pool; ready?: Promise<unknown>; s3?: S3Client; s3Public?: S3Client };

// PostgreSQL (Docker locally, Neon in production). Schema changes are numbered migrations that run once,
// in order, under a lock, so cold starts cost a single SELECT. Add new ones to the end; never edit old ones.
export const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS projects (id text PRIMARY KEY, owner text NOT NULL, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE IF NOT EXISTS desks (owner text PRIMARY KEY, data jsonb NOT NULL);
   CREATE TABLE IF NOT EXISTS images (key text PRIMARY KEY, owner text NOT NULL, size bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE IF NOT EXISTS shares (code text PRIMARY KEY, project_id text NOT NULL, owner text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS size bigint GENERATED ALWAYS AS (octet_length(data::text)) STORED;
   ALTER TABLE images ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'ready';
   ALTER TABLE images ADD COLUMN IF NOT EXISTS mime text;
   CREATE TABLE IF NOT EXISTS accounts (owner text PRIMARY KEY, name text, created_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now());
   CREATE TABLE IF NOT EXISTS subscriptions (id text PRIMARY KEY, owner text, customer_id text, customer_email text, product_id text, status text,
     recurring_interval text, amount int, currency text, current_period_end timestamptz, cancel_at_period_end boolean, canceled_at timestamptz,
     ended_at timestamptz, past_due_at timestamptz, modified_at timestamptz, data jsonb, synced_at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE IF NOT EXISTS grants (owner text PRIMARY KEY, until timestamptz NOT NULL, note text, created_at timestamptz NOT NULL DEFAULT now());
   CREATE TABLE IF NOT EXISTS webhook_events (id bigserial PRIMARY KEY, type text, ref text, received_at timestamptz NOT NULL DEFAULT now(), error text, payload jsonb);
   CREATE TABLE IF NOT EXISTS admin_log (id bigserial PRIMARY KEY, action text NOT NULL, target text, detail jsonb, at timestamptz NOT NULL DEFAULT now());`,
  // Listing and usage read small columns instead of the whole document; image use is tracked in a table
  // instead of searching project JSON; every list query has an index that matches its ORDER BY.
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS name text GENERATED ALWAYS AS (coalesce(data->>'name', '')) STORED;
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS example boolean GENERATED ALWAYS AS (coalesce((data->>'example')::boolean, false)) STORED;
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS cards int GENERATED ALWAYS AS (jsonb_array_length(coalesce(data->'nodes', '[]'::jsonb))) STORED;
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS preview jsonb;
   DROP INDEX IF EXISTS projects_owner;
   CREATE INDEX IF NOT EXISTS projects_list ON projects (owner, example, updated_at DESC, id DESC) INCLUDE (size);
   ALTER TABLE images ADD COLUMN IF NOT EXISTS orphaned_at timestamptz;
   DROP INDEX IF EXISTS images_owner;
   CREATE INDEX IF NOT EXISTS images_by_size ON images (owner, size DESC, key DESC);
   CREATE INDEX IF NOT EXISTS images_orphaned ON images (orphaned_at) WHERE orphaned_at IS NOT NULL;
   CREATE INDEX IF NOT EXISTS images_pending ON images (created_at) WHERE status = 'pending';
   CREATE TABLE IF NOT EXISTS image_refs (project_id text NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
     key text NOT NULL REFERENCES images (key) ON DELETE CASCADE, PRIMARY KEY (project_id, key));
   CREATE INDEX IF NOT EXISTS image_refs_key ON image_refs (key);
   INSERT INTO image_refs (project_id, key)
     SELECT DISTINCT p.id, i.key FROM projects p CROSS JOIN LATERAL regexp_matches(p.data::text, '/api/images/([0-9a-f]{24}/[0-9a-f-]{36}\\.[a-z]+)', 'g') m
     JOIN images i ON i.key = m[1] AND i.owner = p.owner ON CONFLICT DO NOTHING;
   UPDATE images i SET orphaned_at = i.created_at WHERE NOT EXISTS (SELECT 1 FROM image_refs r WHERE r.key = i.key);
   DELETE FROM shares a USING shares b WHERE a.project_id = b.project_id AND a.created_at < b.created_at;
   DROP INDEX IF EXISTS shares_project;
   CREATE UNIQUE INDEX IF NOT EXISTS shares_project ON shares (project_id);
   CREATE INDEX IF NOT EXISTS subscriptions_owner ON subscriptions (owner);
   CREATE INDEX IF NOT EXISTS subscriptions_status ON subscriptions (status);
   CREATE INDEX IF NOT EXISTS subscriptions_modified ON subscriptions (modified_at DESC NULLS LAST);
   CREATE INDEX IF NOT EXISTS webhook_events_received ON webhook_events (received_at);
   CREATE INDEX IF NOT EXISTS accounts_last_seen ON accounts (last_seen DESC);
   CREATE INDEX IF NOT EXISTS accounts_email ON accounts (lower(owner));
   -- Running storage total per account, kept exact by triggers in the same transaction as each write.
   ALTER TABLE desks ADD COLUMN IF NOT EXISTS size bigint GENERATED ALWAYS AS (octet_length(data::text)) STORED;
   ALTER TABLE accounts ADD COLUMN IF NOT EXISTS used bigint NOT NULL DEFAULT 0;
   CREATE OR REPLACE FUNCTION track_usage() RETURNS trigger LANGUAGE plpgsql AS $fn$
   BEGIN
     IF TG_OP <> 'INSERT' THEN UPDATE accounts SET used = used - OLD.size WHERE owner = OLD.owner; END IF;
     IF TG_OP <> 'DELETE' THEN
       INSERT INTO accounts (owner, used) VALUES (NEW.owner, NEW.size) ON CONFLICT (owner) DO UPDATE SET used = accounts.used + NEW.size;
     END IF;
     RETURN NULL;
   END $fn$;
   DROP TRIGGER IF EXISTS projects_usage ON projects;
   CREATE TRIGGER projects_usage AFTER INSERT OR DELETE OR UPDATE OF size, owner ON projects FOR EACH ROW EXECUTE FUNCTION track_usage();
   DROP TRIGGER IF EXISTS images_usage ON images;
   CREATE TRIGGER images_usage AFTER INSERT OR DELETE OR UPDATE OF size, owner ON images FOR EACH ROW EXECUTE FUNCTION track_usage();
   DROP TRIGGER IF EXISTS desks_usage ON desks;
   CREATE TRIGGER desks_usage AFTER INSERT OR DELETE OR UPDATE OF size ON desks FOR EACH ROW EXECUTE FUNCTION track_usage();
   INSERT INTO accounts (owner) SELECT owner FROM projects UNION SELECT owner FROM images UNION SELECT owner FROM desks ON CONFLICT DO NOTHING;
   UPDATE accounts a SET used = coalesce((SELECT sum(size) FROM projects WHERE owner = a.owner), 0)
     + coalesce((SELECT sum(size) FROM images WHERE owner = a.owner), 0) + coalesce((SELECT sum(size) FROM desks WHERE owner = a.owner), 0);
   CREATE INDEX IF NOT EXISTS accounts_used ON accounts (used DESC);`,
  // Boards are Yjs documents (doc); data stays as a snapshot derived from it for lists, previews, sharing and export.
  // Size counts the document, which is what the account really stores, or the snapshot for boards not yet converted.
  // People invited to a board are listed by email with their role; the invite link carries a per-board code.
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS doc bytea;
   DROP TRIGGER IF EXISTS projects_usage ON projects;
   DROP INDEX IF EXISTS projects_list;
   ALTER TABLE projects DROP COLUMN IF EXISTS size;
   ALTER TABLE projects ADD COLUMN size bigint GENERATED ALWAYS AS (coalesce(octet_length(doc), octet_length(data::text))) STORED;
   CREATE INDEX IF NOT EXISTS projects_list ON projects (owner, example, updated_at DESC, id DESC) INCLUDE (size);
   CREATE TRIGGER projects_usage AFTER INSERT OR DELETE OR UPDATE OF size, owner ON projects FOR EACH ROW EXECUTE FUNCTION track_usage();
   UPDATE accounts a SET used = coalesce((SELECT sum(size) FROM projects WHERE owner = a.owner), 0)
     + coalesce((SELECT sum(size) FROM images WHERE owner = a.owner), 0) + coalesce((SELECT sum(size) FROM desks WHERE owner = a.owner), 0);
   ALTER TABLE projects ADD COLUMN IF NOT EXISTS invite_code text;
   CREATE UNIQUE INDEX IF NOT EXISTS projects_invite_code ON projects (invite_code) WHERE invite_code IS NOT NULL;
   CREATE TABLE IF NOT EXISTS project_members (project_id text NOT NULL REFERENCES projects (id) ON DELETE CASCADE, email text NOT NULL,
     role text NOT NULL CHECK (role IN ('editor', 'viewer')), invited_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
     joined_at timestamptz, PRIMARY KEY (project_id, email));
   CREATE INDEX IF NOT EXISTS project_members_email ON project_members (email, project_id);
   -- Who uploaded an image and for which board: an editor's uploads are the owner's, but stay theirs to confirm.
   ALTER TABLE images ADD COLUMN IF NOT EXISTS uploaded_by text;
   ALTER TABLE images ADD COLUMN IF NOT EXISTS project_id text;
   UPDATE images SET uploaded_by = owner WHERE uploaded_by IS NULL;
   CREATE INDEX IF NOT EXISTS images_project ON images (project_id) WHERE project_id IS NOT NULL;`,
];

async function migrate(pool: Pool) {
  const client = await pool.connect();
  try {
    await client.query('CREATE TABLE IF NOT EXISTS schema_version (version int NOT NULL)');
    const current = async () => Number((await client.query('SELECT max(version) AS v FROM schema_version')).rows[0].v ?? 0);
    if ((await current()) >= MIGRATIONS.length) return;
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(724001)'); // one instance migrates; the others wait, then see it done
    for (let v = await current(); v < MIGRATIONS.length; v++) {
      await client.query(MIGRATIONS[v]);
      await client.query('INSERT INTO schema_version (version) VALUES ($1)', [v + 1]);
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  finally { client.release(); }
}

export async function db() {
  // pg already treats prefer/require/verify-ca as verify-full; saying so explicitly keeps that strict check and silences its warning.
  const url = process.env.DATABASE_URL?.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full');
  g.pool ??= new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX || 5) });
  // A failed start (database briefly unreachable) is retried on the next request instead of sticking.
  g.ready ??= migrate(g.pool).catch((e) => { g.ready = undefined; throw e; });
  await g.ready;
  return g.pool;
}

/** Runs `fn` in a transaction on one connection. */
export async function tx<T>(fn: (c: import('pg').PoolClient) => Promise<T>) {
  const client = await (await db()).connect();
  try { await client.query('BEGIN'); const r = await fn(client); await client.query('COMMIT'); return r; }
  catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  finally { client.release(); }
}

/** Keyset pagination: an opaque cursor for the last row of a page. */
export const cursor = {
  encode: (...parts: (string | number)[]) => Buffer.from(JSON.stringify(parts)).toString('base64url'),
  decode: (c: string | null): (string | number)[] | null => { try { return c ? JSON.parse(Buffer.from(c, 'base64url').toString()) : null; } catch { return null; } },
};
export const pageSize = (req: Request, def = 50, max = 100) => Math.min(max, Math.max(1, Number(new URL(req.url).searchParams.get('limit')) || def));

// Any S3-compatible store: MinIO locally, Cloudflare R2 in production.
export const bucket = () => process.env.S3_BUCKET!;
const s3Client = (endpoint?: string) => new S3Client({
  endpoint,
  region: process.env.S3_REGION || 'auto',
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
});
/** For the server's own requests (S3_ENDPOINT, which may be an internal address such as http://storage:8333). */
export function s3() { return g.s3 ??= s3Client(process.env.S3_ENDPOINT); }
/** For signed links the browser opens: S3_PUBLIC_ENDPOINT when the browser reaches storage at a different address. */
export function s3Public() { return g.s3Public ??= process.env.S3_PUBLIC_ENDPOINT ? s3Client(process.env.S3_PUBLIC_ENDPOINT) : s3(); }

// Image keys are namespaced by a hash of the owner so ownership can be checked from the key.
export const prefixOf = (owner: string) => createHash('sha256').update(owner).digest('hex').slice(0, 24);
export const ownerPrefix = (user: User) => prefixOf(user.id);

export async function withUser(handler: (user: User) => Promise<Response>) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  try {
    await touchAccount(user);
    return await handler(user);
  }
  catch (error) { console.error(error); return NextResponse.json({ error: 'Server error' }, { status: 500 }); }
}

// Limits. Free accounts get 500 MB of cloud storage, Pro 50 GB. Text gets a 50 MB allowance past the
// limit so typing never stops abruptly; images and new files stop exactly at the limit.
const MB = 1024 * 1024;
// Self-hosted copies have no storage limit (only the server's disk) unless STORAGE_LIMIT_MB sets one.
export const UNLIMITED = process.env.SELF_HOSTED === 'true' && !process.env.STORAGE_LIMIT_MB;
export const FREE_LIMIT = UNLIMITED ? Number.MAX_SAFE_INTEGER : Number(process.env.STORAGE_LIMIT_MB || 500) * MB;
export const PRO_LIMIT = Number(process.env.PRO_STORAGE_LIMIT_GB || 50) * 1024 * MB;
export const TEXT_ALLOWANCE = 50 * MB;
export const CARD_TEXT_CAP = 100 * 1024;
export const storageFull = (error = 'Storage full. Delete some images or projects to free space, or upgrade to Pro.') =>
  NextResponse.json({ error, quota: true }, { status: 413 });

/** Bytes this account uses across PostgreSQL (projects, desk) and the bucket (images, including uploads in progress). */
export async function usage(owner: string, c?: Pick<import('pg').PoolClient, 'query'>) {
  const { rows } = await (c ?? await db()).query('SELECT used FROM accounts WHERE owner = $1', [owner]);
  return Number(rows[0]?.used ?? 0);
}

/** Records that an account exists (for the admin view); writes at most once an hour per account. */
export async function touchAccount(user: User) {
  await (await db()).query(
    `INSERT INTO accounts (owner, name) VALUES ($1, $2)
     ON CONFLICT (owner) DO UPDATE SET last_seen = now(), name = excluded.name WHERE accounts.last_seen < now() - interval '1 hour'`, [user.id, user.name]);
}

export const isAdmin = (user: User | null) => !!user && !!process.env.ADMIN_EMAIL && user.email.toLowerCase() === process.env.ADMIN_EMAIL.trim().toLowerCase();

/** The project behind a public share code, or null once the share is deleted. */
export async function sharedProject(code: string) {
  const { rows } = await (await db()).query('SELECT p.data FROM shares s JOIN projects p ON p.id = s.project_id WHERE s.code = $1', [code]);
  return rows[0]?.data ?? null;
}

/** Keeps image_refs in step with the images a project's cards show, and flags images nothing uses any more. */
export async function syncImageRefs(c: import('pg').PoolClient, projectId: string, owner: string, srcs: string[]) {
  const keys = [...new Set(srcs.filter((s) => s.startsWith('/api/images/')).map((s) => s.slice('/api/images/'.length).split('?')[0]))];
  const removed = (await c.query('DELETE FROM image_refs WHERE project_id = $1 AND NOT (key = ANY($2)) RETURNING key', [projectId, keys])).rows.map((r) => r.key);
  if (keys.length) {
    await c.query('INSERT INTO image_refs (project_id, key) SELECT $1, key FROM images WHERE key = ANY($2) AND owner = $3 ON CONFLICT DO NOTHING', [projectId, keys, owner]);
    await c.query('UPDATE images SET orphaned_at = NULL WHERE key = ANY($1) AND owner = $2 AND orphaned_at IS NOT NULL', [keys, owner]);
  }
  await markOrphans(c, removed);
}

export async function markOrphans(c: import('pg').PoolClient, keys: string[]) {
  if (keys.length) await c.query('UPDATE images i SET orphaned_at = now() WHERE key = ANY($1) AND orphaned_at IS NULL AND NOT EXISTS (SELECT 1 FROM image_refs r WHERE r.key = i.key)', [keys]);
}
