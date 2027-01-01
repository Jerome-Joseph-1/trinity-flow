import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { currentUser } from '@/auth';
import { billingEnabled } from '@/lib/billing';
import { dodoEnvironment } from '@/lib/dodo';
import { db, isAdmin } from '@/lib/server';
import { SubmitButton } from '../ui';
import { cancelAtPeriodEnd, grantPro, linkSubscription, resyncAll, revokeGrant, revokeNow, uncancel } from './actions';

export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const d = (v: string | Date | null) => (v ? new Date(v).toISOString().slice(0, 16).replace('T', ' ') : '—');
// Dodo charges in local currencies, and not all have two decimals (yen has none).
const money = (minor: number | null, cur: string | null) => {
  if (minor == null || !cur) return '—';
  const f = new Intl.NumberFormat('en', { style: 'currency', currency: cur, currencyDisplay: 'code' });
  return f.format(minor / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2));
};
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

const PAGE = 50;

export default async function Admin({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await currentUser();
  if (!isAdmin(user)) notFound(); // indistinguishable from a page that doesn't exist

  const page = Math.max(0, Number((await searchParams).page) || 0);
  const pool = await db();
  const [stats, subs, unlinked, grants, events, log, heavy] = await Promise.all([
    pool.query(`SELECT (SELECT count(*) FROM accounts) AS accounts,
      (SELECT count(*) FROM subscriptions WHERE status = 'active') AS active,
      (SELECT count(*) FROM subscriptions WHERE status = 'active' AND cancel_at_period_end) AS cancelling,
      (SELECT count(*) FROM subscriptions WHERE status IN ('past_due','on_hold')) AS past_due,
      (SELECT count(*) FROM subscriptions WHERE canceled_at > now() - interval '30 days') AS cancelled_30d,
      (SELECT count(*) FROM grants WHERE until > now()) AS grants,
      (SELECT count(*) FROM webhook_events WHERE error IS NOT NULL AND received_at > now() - interval '7 days') AS webhook_errors,
      (SELECT max(received_at) FROM webhook_events) AS last_webhook`),
    pool.query('SELECT * FROM subscriptions ORDER BY modified_at DESC NULLS LAST, id LIMIT $1 OFFSET $2', [PAGE + 1, page * PAGE]),
    pool.query('SELECT id, customer_email, status FROM subscriptions WHERE owner IS NULL ORDER BY modified_at DESC NULLS LAST LIMIT 50'),
    pool.query('SELECT * FROM grants WHERE until > now() ORDER BY until DESC LIMIT 100'),
    pool.query('SELECT id, type, ref, received_at, error FROM webhook_events ORDER BY id DESC LIMIT 30'),
    pool.query('SELECT * FROM admin_log ORDER BY id DESC LIMIT 30'),
    pool.query('SELECT owner, last_seen, used FROM accounts ORDER BY used DESC LIMIT 20'),
  ]);
  const s = stats.rows[0];

  return (
    <main className="admin">
      <h1>Admin</h1>
      <p className="muted">Dodo Payments: {billingEnabled() ? dodoEnvironment() : 'not configured'} · last webhook {d(s.last_webhook)}. Refunds and disputes are handled in the Dodo Payments dashboard.</p>

      <div className="stats">
        {[['Accounts', s.accounts], ['Active', s.active], ['Cancelling', s.cancelling], ['Past due', s.past_due], ['Cancelled (30d)', s.cancelled_30d], ['Manual grants', s.grants], ['Webhook errors (7d)', s.webhook_errors]]
          .map(([k, v]) => <div key={k} className={`stat${(k === 'Webhook errors (7d)' || k === 'Past due') && Number(v) > 0 ? ' alert' : ''}`}><b>{v}</b><span>{k}</span></div>)}
      </div>

      <section>
        <h2>Fix things</h2>
        <div className="admin-forms">
          <form action={resyncAll}><p>Missed or failed webhooks? Pull every subscription from Dodo Payments again.</p><SubmitButton className="btn sec">Resync from Dodo</SubmitButton></form>
          <form action={grantPro}>
            <p>Emergency or goodwill access: give an account Pro without a payment.</p>
            <input className="input" name="owner" placeholder="Account email" required />
            <input className="input" name="days" type="number" min={1} max={3650} defaultValue={30} aria-label="Days" />
            <input className="input" name="note" placeholder="Reason (kept in the log)" />
            <SubmitButton className="btn pri">Grant Pro</SubmitButton>
          </form>
        </div>
      </section>

      {unlinked.rows.length > 0 && (
        <section>
          <h2>Payments not linked to an account</h2>
          <p className="muted">Usually someone paid with a different email. Link the subscription to their account email.</p>
          {unlinked.rows.map((u) => (
            <form key={u.id} action={linkSubscription} className="inline">
              <input type="hidden" name="id" value={u.id} />
              <code>{u.customer_email ?? u.id}</code><span>{u.status}</span>
              <input className="input" name="owner" placeholder="Account email" required />
              <SubmitButton>Link</SubmitButton>
            </form>
          ))}
        </section>
      )}

      <section>
        <h2>Subscriptions</h2>
        <div className="table-wrap"><table>
          <thead><tr><th>Account</th><th>Status</th><th>Plan</th><th>Period ends</th><th>Cancelled</th><th>Updated</th><th /></tr></thead>
          <tbody>{subs.rows.length === 0 && <tr><td colSpan={7} className="muted">None yet.</td></tr>}{subs.rows.slice(0, PAGE).map((r) => (
            <tr key={r.id}>
              <td>{r.owner ?? <i>unlinked</i>}<br /><small>{r.customer_email}</small></td>
              <td><span className={`pill ${r.status}`}>{r.status}{r.cancel_at_period_end ? ' · ends' : ''}</span></td>
              <td>{money(r.amount, r.currency)} / {r.recurring_interval}</td>
              <td>{d(r.current_period_end)}</td><td>{d(r.canceled_at)}</td><td>{d(r.modified_at)}</td>
              <td className="acts">
                {r.status === 'active' && !r.cancel_at_period_end && <form action={cancelAtPeriodEnd}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn sm">Cancel at period end</SubmitButton></form>}
                {r.cancel_at_period_end && r.status === 'active' && <form action={uncancel}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn sm">Uncancel</SubmitButton></form>}
                {['active', 'past_due', 'on_hold', 'paused'].includes(r.status) && <form action={revokeNow}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn sm danger-text">Revoke now</SubmitButton></form>}
                <form action={linkSubscription}><input type="hidden" name="id" value={r.id} /><input className="input xs" name="owner" placeholder="Re-link to email" /><SubmitButton className="btn sm">Link</SubmitButton></form>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
        {(page > 0 || subs.rows.length > PAGE) && (
          <nav className="pager">
            {page > 0 ? <a className="btn sm" href={`/admin?page=${page - 1}`}>Newer</a> : <span />}
            <span className="muted">Page {page + 1}</span>
            {subs.rows.length > PAGE ? <a className="btn sm" href={`/admin?page=${page + 1}`}>Older</a> : <span />}
          </nav>
        )}
      </section>

      <section>
        <h2>Manual grants</h2>
        {grants.rows.length === 0 ? <p className="muted">None.</p> : grants.rows.map((g) => (
          <form key={g.owner} action={revokeGrant} className="inline">
            <input type="hidden" name="owner" value={g.owner} />
            <code>{g.owner}</code><span>until {d(g.until)}</span><span className="muted">{g.note}</span>
            <SubmitButton className="btn sm danger-text">Revoke</SubmitButton>
          </form>
        ))}
      </section>

      <section className="two">
        <div><h2>Largest accounts</h2><table><tbody>{heavy.rows.length === 0 && <tr><td className="muted">None yet.</td></tr>}{heavy.rows.map((h) => <tr key={h.owner}><td>{h.owner}</td><td>{mb(Number(h.used))}</td><td>{d(h.last_seen)}</td></tr>)}</tbody></table></div>
        <div><h2>Recent webhooks</h2><table><tbody>{events.rows.length === 0 && <tr><td className="muted">None yet.</td></tr>}{events.rows.map((e) => <tr key={e.id} className={e.error ? 'bad' : ''}><td>{e.type}</td><td>{d(e.received_at)}</td><td>{e.error ? <small>{e.error.slice(0, 80)}</small> : 'ok'}</td></tr>)}</tbody></table></div>
      </section>

      <section>
        <h2>Audit log</h2>
        <table><tbody>{log.rows.length === 0 && <tr><td className="muted">None yet.</td></tr>}{log.rows.map((l) => <tr key={l.id} className={l.detail?.ok === false ? 'bad' : ''}><td>{d(l.at)}</td><td>{l.action}</td><td>{l.target}</td><td><small>{l.detail?.error ?? (l.detail?.detail ? JSON.stringify(l.detail.detail) : '')}</small></td></tr>)}</tbody></table>
      </section>
    </main>
  );
}
