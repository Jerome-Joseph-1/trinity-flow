import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, Cloud, Monitor, Server } from 'lucide-react';
import { billingEnabled, currentPrices } from '@/lib/billing';
import { FREE_STORAGE, LAUNCH_UNTIL, PLANS, PRO_STORAGE, SITE, fmtDate } from '@/lib/plans';
import { FAQ, JsonLd, SiteFooter, SiteHeader } from './site';
import { AccountAction } from './site-auth';

export const metadata: Metadata = {
  title: { absolute: 'Askedin Flow · An open-source research board for independent researchers' },
  description: 'Add people, events, claims and sources as cards, connect them, and mark what’s verified. Free and open source; pay only if you want cloud storage.',
  alternates: { canonical: '/' },
};
export const revalidate = 3600; // prices come from the payment provider, refreshed hourly

const LANDING_FAQ = ['Who can see my research?', 'Can I get my data out?', 'What happens if I stop paying?', 'Is there a team plan?'];
const SELF_HOST = `${SITE.github}#self-hosting-with-docker`;

const Calendar = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
const Doc = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /></svg>;

function Where({ icon, name, what, rows, action }: { icon: React.ReactNode; name: string; what: string; rows: [string, string][]; action: React.ReactNode }) {
  return (
    <div>
      <span className="ic" aria-hidden="true">{icon}</span>
      <h3>{name}</h3>
      <p className="what">{what}</p>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="act">{action}</div>
    </div>
  );
}

function Plan({ name, forWho, price, per, note, cta, rows, pro }: {
  name: string; forWho: string; price: string; per?: string; note: string; cta: React.ReactNode; rows: [string, string][]; pro?: boolean;
}) {
  return (
    <div className={`lp-plan${pro ? ' pro' : ''}`}>
      <h3>{name}</h3>
      <p className="lp-for">{forWho}</p>
      <p className="lp-price">{price}{per && <small> {per}</small>}</p>
      <p className="lp-alt">{note}</p>
      {cta}
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </div>
  );
}

export default async function Landing() {
  const price = await currentPrices();
  const faq = FAQ.filter(([q]) => LANDING_FAQ.includes(q));
  return (
    <div className="site lp">
      <SiteHeader />
      <main>
        <section className="lp-wrap lp-hero">
          <h1>Put your research on one board</h1>
          <p className="lp-lead">Askedin Flow is a free, open-source tool for independent researchers. Add people, events, claims and sources as cards, connect them, and mark what’s verified.</p>
          <div className="lp-ctas">
            <Link href="/app" className="btn pri lg">Open the app</Link>
            <a href={SITE.github} className="btn sec lg" rel="noopener">View on GitHub</a>
          </div>
        </section>

        <div className="lp-stage">
          <div className="lp-wrap">
            <img className="lp-shot" src="/landing/hero.webp" width={2880} height={1800} fetchPriority="high"
              alt="An Askedin Flow board for a harbor dredging investigation: cards for events, claims, companies and documents joined by labelled connections, with a claim open in the side panel marked Alleged and a checklist of next steps." />
          </div>
        </div>

        <section className="lp-band">
          <div className="lp-wrap lp-cols">
            <div className="lp-feat">
              <div className="lp-vis" aria-hidden="true">
                <div className="lp-disc" style={{ left: 14, top: 24 }}><div className="c">DR</div><div className="n">Dana Ruiz</div><div className="r">Councillor</div></div>
                <div className="lp-mc" style={{ left: 128, top: 20 }}><div className="t"><Calendar />Council awards the contract</div><div className="s">14 Mar 2026 · 7–2 vote</div></div>
                <div className="lp-mc" style={{ left: 104, top: 92, width: 184 }}><div className="t"><Doc />Bid evaluation memo</div><div className="q">“Highest on readiness” p. 6</div></div>
              </div>
              <h3>Cards for every kind of fact</h3>
              <p>People, organisations, events, claims, documents, links and images, each with its own fields: dates, quotes, page numbers, sources.</p>
            </div>
            <div className="lp-feat">
              <div className="lp-vis" aria-hidden="true">
                <svg width="100%" height="168" style={{ position: 'absolute', inset: 0 }}>
                  <path d="M112 56 C176 56 160 120 214 120" fill="none" stroke="#A9A59B" strokeWidth="1.25" />
                  <path d="M208 116 L215 120 L208 124" fill="none" stroke="#A9A59B" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="lp-mc" style={{ left: 16, top: 30, width: 104 }}><div className="t">Interview</div><div className="s">Spoke 3 Mar</div></div>
                <div className="lp-mc" style={{ left: 208, top: 94, width: 120 }}><div className="t">Waiver signed</div><div className="s">9 Jan 2026</div></div>
                <span className="lp-el" style={{ left: 166, top: 88 }}>contradicts</span>
              </div>
              <h3>Connections with names</h3>
              <p>Drag from one card to another and say how they relate: “contradicts”, “funded by”, “occurred before”.</p>
            </div>
            <div className="lp-feat">
              <div className="lp-vis" aria-hidden="true">
                <div className="lp-pills">
                  <span className="lp-pill ver"><Check size={13} strokeWidth={2.4} />Verified</span>
                  <span className="lp-pill all">Alleged</span>
                  <span className="lp-pill hyp">Hypothesis</span>
                  <span className="lp-pill q">Open question</span>
                </div>
              </div>
              <h3>A status on every claim</h3>
              <p>Mark claims as verified, alleged, a hypothesis or an open question, then filter the board by status.</p>
            </div>
          </div>
        </section>

        <section className="lp-band">
          <div className="lp-wrap lp-split">
            <div>
              <h2>Notes inside cards</h2>
              <p>Any card can hold a full write-up. Type <kbd className="lp-kbd">/</kbd> for headings, lists, checklists and quotes. Notes are saved as Markdown.</p>
            </div>
            <img className="lp-shot-sm" src="/landing/note.webp" width={1921} height={1321} loading="lazy"
              alt="The notes editor open on an interview card, with a title, summary, key facts and a checklist of open questions." />
          </div>
        </section>

        <section className="lp-band">
          <div className="lp-wrap">
            <h2>Where your boards are stored</h2>
            <div className="lp-where">
              <Where icon={<Monitor size={22} strokeWidth={1.75} />} name="This browser" what="Open the app and start. Boards stay on this device."
                rows={[['Sign-in', 'None'], ['Storage', 'This device'], ['Share links', 'Sign in to share']]}
                action={<Link href="/app">Open the app →</Link>} />
              <Where icon={<Cloud size={22} strokeWidth={1.75} />} name="Your account" what="Private boards that follow you to every device."
                rows={[['Sign-in', 'Google'], ['Storage', `${FREE_STORAGE} free · ${PRO_STORAGE} Pro`], ['Share links', 'Read-only']]}
                action={<AccountAction />} />
              <Where icon={<Server size={22} strokeWidth={1.75} />} name="Your server" what="The whole app on your own machine, under the MIT licence."
                rows={[['Sign-in', 'Google, or none'], ['Storage', 'Your own disk'], ['Share links', 'Read-only']]}
                action={<><pre className="lp-code">docker compose --profile app up -d</pre><a href={SELF_HOST} rel="noopener">Setup guide →</a></>} />
            </div>
          </div>
        </section>

        <section className="lp-band" id="pricing">
          <div className="lp-wrap">
            <div className="lp-pr-h"><h2>Pricing</h2><p>Every plan has every feature. You only pay for cloud storage.</p></div>
            <div className="lp-plans">
              <Plan name="Free" forWho="In your browser, or signed in for sync across devices." price="$0" note="Free for good."
                cta={<Link href="/app" className="btn sec">Open the app</Link>}
                rows={[['Cloud storage', FREE_STORAGE], ['Boards', 'Unlimited'], ['Features', 'All'], ['Support', 'Email']]} />
              <Plan pro name="Pro" forWho="For large boards, lots of images, or many projects." price={`$${price.monthly}`} per="/month"
                note={`or $${price.yearly} a year. Launch price, kept while you stay subscribed.`}
                cta={billingEnabled() ? <Link href="/pricing" className="btn pri">Go Pro</Link> : <span className="btn pri soon" aria-disabled="true">Coming soon</span>}
                rows={[['Cloud storage', PRO_STORAGE], ['Boards', 'Unlimited'], ['Features', 'All'], ['Support', 'Priority email']]} />
              <Plan name="Self-hosted" forWho="On your own server, with your own database and storage." price="$0" note="MIT licensed. Set up with Docker."
                cta={<a href={SELF_HOST} className="btn sec" rel="noopener">Read the setup guide</a>}
                rows={[['Cloud storage', 'Your own'], ['Boards', 'Unlimited'], ['Features', 'All'], ['Support', 'GitHub issues']]} />
            </div>
            <p className="lp-small">{!billingEnabled() && 'Pro isn’t available yet and will be released soon; every feature works on the free plan today. '}Launch prices apply to subscriptions started before {fmtDate(LAUNCH_UNTIL)}. After that, new subscriptions are ${PLANS.monthly.regular}/month or ${PLANS.yearly.regular}/year. Cancel any time; nothing is deleted.</p>
          </div>
        </section>

        <section className="lp-band last">
          <div className="lp-wrap">
            <h2>Questions</h2>
            <dl className="lp-faq">{faq.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={{
        '@context': 'https://schema.org', '@graph': [
          {
            '@type': 'SoftwareApplication', name: 'Askedin Flow', url: SITE.url, applicationCategory: 'ProductivityApplication', operatingSystem: 'Web',
            description: 'An open-source research board for independent researchers.',
            offers: [
              { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
              { '@type': 'Offer', name: 'Pro (monthly)', price: String(price.monthly), priceCurrency: 'USD' },
              { '@type': 'Offer', name: 'Pro (yearly)', price: String(price.yearly), priceCurrency: 'USD' },
            ],
          },
          { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
        ],
      }} />
    </div>
  );
}
