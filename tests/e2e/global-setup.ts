import { Pool } from 'pg';

// A new, empty database for this run (see playwright.config.ts); the app creates its schema on the first request.
// Databases from earlier runs are removed.
export default async function setup() {
  const url = new URL(process.env.E2E_DATABASE_URL!);
  const name = url.pathname.slice(1);
  const admin = new Pool({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
  const old = (await admin.query("SELECT datname FROM pg_database WHERE datname LIKE 'flow\\_e2e\\_%' AND datname <> $1", [name])).rows;
  for (const { datname } of old) await admin.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`).catch(() => {});
  await admin.query(`CREATE DATABASE "${name}"`).catch((e) => { if (!/already exists/.test(e.message)) throw e; });
  await admin.end();
}
