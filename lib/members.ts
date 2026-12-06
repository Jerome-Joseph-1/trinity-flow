import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { User } from '@/auth';
import { MAX_MEMBERS, emailKey, type Role } from './boards';
import { mailer } from './mailer';
import { db, tx } from './server';
import { revokeLive } from './live-auth';

/**
 * People invited to a board. The owner lists them by email with a role; the invite link opens the board
 * only for someone signed in with one of those addresses.
 */
export type Member = { email: string; role: Exclude<Role, 'owner'>; joined: boolean };
export type Members = { owner: string; members: Member[]; code: string | null };

const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
export const validEmail = (e: string) => e.length <= 254 && EMAIL.test(e);
const isRole = (r: unknown): r is Member['role'] => r === 'editor' || r === 'viewer';
export const newCode = () => randomBytes(16).toString('base64url');

export class MemberError extends Error { constructor(message: string, public status = 400) { super(message); } }

async function ownerRow(c: Pick<PoolClient, 'query'>, id: string, user: User, lock = false) {
  const row = (await c.query(`SELECT owner, name, invite_code FROM projects WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!row || row.owner !== user.id) throw new MemberError('Not found', 404);
  return row as { owner: string; name: string; invite_code: string | null };
}

async function read(c: Pick<PoolClient, 'query'>, id: string, owner: string, code: string | null): Promise<Members> {
  const { rows } = await c.query('SELECT email, role, joined_at FROM project_members WHERE project_id = $1 ORDER BY created_at, email', [id]);
  return { owner, code, members: rows.map((r) => ({ email: r.email, role: r.role, joined: !!r.joined_at })) };
}

/** The member list. Everyone on the board sees who else is; only the owner sees the invite code. */
export async function listMembers(id: string, user: User): Promise<Members> {
  const pool = await db();
  const row = (await pool.query(
    `SELECT p.owner, p.invite_code, m.role FROM projects p LEFT JOIN project_members m ON m.project_id = p.id AND m.email = $2 WHERE p.id = $1`,
    [id, emailKey(user.email)])).rows[0];
  if (!row || (row.owner !== user.id && !row.role)) throw new MemberError('Not found', 404);
  return read(pool, id, row.owner, row.owner === user.id ? row.invite_code : null);
}

/** Adds people (or changes the role of those already invited). Sends each new person the invite, if mail is set up. */
export async function invite(id: string, user: User, list: { email: string; role: Member['role'] }[], origin: string): Promise<Members & { mailed: string[] }> {
  if (!Array.isArray(list) || !list.length) throw new MemberError('Add at least one email address.');
  const wanted = list.map((x) => ({ email: emailKey(String(x?.email ?? '')), role: x?.role }));
  for (const x of wanted) {
    if (!validEmail(x.email)) throw new MemberError(`“${x.email || ' '}” isn’t an email address.`);
    if (!isRole(x.role)) throw new MemberError('Choose Can edit or Can view.');
    if (x.email === emailKey(user.email)) throw new MemberError('That’s you: you already own this board.');
  }
  const added: string[] = [];
  const result = await tx(async (c) => {
    const p = await ownerRow(c, id, user, true); // one invite at a time per board, so the limit holds
    const have = new Set((await c.query('SELECT email FROM project_members WHERE project_id = $1', [id])).rows.map((r) => r.email as string));
    const fresh = [...new Set(wanted.map((x) => x.email))].filter((e) => !have.has(e));
    if (have.size + fresh.length > MAX_MEMBERS) throw new MemberError(`A board can be shared with up to ${MAX_MEMBERS} people.`);
    for (const x of wanted) {
      await c.query(
        `INSERT INTO project_members (project_id, email, role, invited_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (project_id, email) DO UPDATE SET role = excluded.role`, [id, x.email, x.role, user.id]);
      if (!have.has(x.email) && !added.includes(x.email)) added.push(x.email);
    }
    let code = p.invite_code;
    if (!code) { code = newCode(); await c.query('UPDATE projects SET invite_code = $2 WHERE id = $1', [id, code]); }
    return { ...(await read(c, id, p.owner, code)), name: p.name };
  });
  const link = inviteLink(origin, result.code!);
  const mailed: string[] = [];
  for (const email of added) {
    const role = wanted.find((x) => x.email === email)!.role;
    const { sent } = await mailer().sendInvite({ to: email, from: { name: user.name, email: user.email }, board: result.name, link, role }).catch(() => ({ sent: false }));
    if (sent) mailed.push(email);
  }
  const { name: _, ...members } = result;
  return { ...members, mailed };
}

export async function setRole(id: string, user: User, email: string, role: unknown): Promise<Members> {
  if (!isRole(role)) throw new MemberError('Choose Can edit or Can view.');
  const out = await tx(async (c) => {
    const p = await ownerRow(c, id, user, true);
    const { rowCount } = await c.query('UPDATE project_members SET role = $3 WHERE project_id = $1 AND email = $2', [id, emailKey(email), role]);
    if (!rowCount) throw new MemberError('That person isn’t on this board.', 404);
    return read(c, id, p.owner, p.invite_code);
  });
  await revokeLive(id, emailKey(email)); // live connections reconnect with the new role
  return out;
}

export async function removeMember(id: string, user: User, email: string): Promise<Members> {
  const out = await tx(async (c) => {
    const p = await ownerRow(c, id, user, true);
    await c.query('DELETE FROM project_members WHERE project_id = $1 AND email = $2', [id, emailKey(email)]);
    return read(c, id, p.owner, p.invite_code);
  });
  await revokeLive(id, emailKey(email));
  return out;
}

/** A new invite link; the old one stops working. People already on the list keep their access. */
export async function resetLink(id: string, user: User): Promise<Members> {
  return tx(async (c) => {
    const p = await ownerRow(c, id, user, true);
    const code = newCode();
    await c.query('UPDATE projects SET invite_code = $2 WHERE id = $1', [id, code]);
    return read(c, id, p.owner, code);
  });
}

export const inviteLink = (origin: string, code: string) => `${origin.replace(/\/$/, '')}/app/invite/${code}`;

/**
 * Opening an invite link. Only someone signed in with an invited address gets in; everyone else learns
 * that they need an invite, without learning anything about the board.
 */
export async function openInvite(code: string, user: User): Promise<{ id: string } | { error: 'invalid' | 'not-invited' }> {
  if (!/^[\w-]{10,64}$/.test(code)) return { error: 'invalid' };
  const pool = await db();
  const p = (await pool.query('SELECT id, owner FROM projects WHERE invite_code = $1', [code])).rows[0];
  if (!p) return { error: 'invalid' };
  if (p.owner === user.id) return { id: p.id };
  const { rowCount } = await pool.query('UPDATE project_members SET joined_at = coalesce(joined_at, now()) WHERE project_id = $1 AND email = $2', [p.id, emailKey(user.email)]);
  return rowCount ? { id: p.id } : { error: 'not-invited' };
}

/** Boards other people shared with this person, for their project list. */
export async function sharedWithMe(user: User) {
  const { rows } = await (await db()).query(
    `SELECT p.id, p.name, p.cards, p.preview, p.owner, m.role, (extract(epoch FROM p.updated_at) * 1000)::bigint AS updated
     FROM project_members m JOIN projects p ON p.id = m.project_id WHERE m.email = $1 ORDER BY p.updated_at DESC LIMIT 100`, [emailKey(user.email)]);
  return rows.map((r) => ({ id: r.id, name: r.name, cards: r.cards, preview: r.preview, updatedAt: Number(r.updated), owner: r.owner, role: r.role as Member['role'] }));
}
