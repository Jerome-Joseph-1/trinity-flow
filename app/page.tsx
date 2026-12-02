import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, ChevronDown } from 'lucide-react';
import { billingEnabled, currentPrices } from '@/lib/billing';
import { FREE_STORAGE, LAUNCH_UNTIL, PLANS, PRO_STORAGE, SITE, fmtDate } from '@/lib/plans';
import { JsonLd, SiteFooter, SiteHeader } from './site';
import { AccountAction } from './site-auth';
import { EXAMPLE_META as EXAMPLES } from '@/lib/examples-meta';
import { HeroBoard } from './hero-board';
import { AccountArt, BrowserArt, ServerArt } from './landing-art';
import './landing.css';

export const metadata: Metadata = {
  title: { absolute: 'Askedin Flow · An open-source research board for independent researchers' },
  description: 'Lay out the people, events, claims and sources you’ve gathered, connect them, and see what’s confirmed and what still needs checking. Free and open source.',
  alternates: { canonical: '/' },
};
export const revalidate = 3600; // prices come from the payment provider, refreshed hourly

const SELF_HOST = `${SITE.github}#self-hosting-with-docker`;


const QUESTIONS: [string, string][] = [
  ['Who can see my boards?', 'Only you. A board stays private unless you make a read-only link, and you can delete that link at any time.'],
  ['Is it really free?', `Yes. Every feature is free, with ${FREE_STORAGE} of cloud storage. Pro only adds more storage, for people who keep a lot of images.`],
  ['Do I need an account?', 'No. Boards are saved in your browser until you choose to sign in. Once you sign in, they’re kept in your private cloud storage and on every device you use.'],
  ['Can I get my data out?', 'Yes. Settings › Download everything gives you a zip of every board and image. You can import it into any copy of the app.'],
  ['Can I run it on my own server?', 'Yes. The app is MIT licensed. One Docker command starts the app, a database and file storage, and the setup guide on GitHub walks you through it.'],
  ['Can I work with a team?', 'Not yet. Shared boards are next on the list.'],
];

const Cal = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
const Doc = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /></svg>;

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
  return (
    <div className="site lp">
      <SiteHeader />
      <main>
        <section className="lp-wrap lp-hero">
          <h1>See how your research fits together</h1>
          <p className="lp-lead">A free, open-source board for independent research. Lay out the people, events, claims and sources you’ve gathered, connect them, and see what’s confirmed and what still needs checking.</p>
          <div className="lp-ctas">
            <Link href="/app" className="btn pri lg">Open the app</Link>
            <a href="#examples" className="btn sec lg">Explore an example</a>
          </div>
          <p className="lp-reassure">It runs in your browser, and you don’t need an account to start.</p>
        </section>

        <div className="lp-stage"><div className="lp-wrap wide"><HeroBoard /></div></div>

        <section className="lp-band" id="examples">
          <div className="lp-wrap">
            <h2>See it on a real story</h2>
            <p className="lp-sub">Open any of them in the app and change whatever you like.</p>
            <div className="lp-ex-grid">
              {EXAMPLES.map((e) => (
                <Link key={e.slug} className="lp-ex" href={`/app?example=${e.slug}`}>
                  <img src={`/landing/ex-${e.slug}.webp`} width={1200} height={e.h} loading="lazy" alt={`${e.name} board`} />
                  <div className="lp-ex-b">
                    <span className="lp-tag" style={{ color: e.ink }}><i style={{ background: e.dot }} />{e.tag}</span>
                    <h3>{e.name}</h3>
                    <p>{e.text}</p>
                    <span className="btn sec sm lp-go">Open example</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-band tint">
          <div className="lp-wrap">
            <h2>How it works</h2>
            <div className="lp-steps">
              <div>
                <div className="lp-vis" aria-hidden="true">
                  <div className="lp-disc" style={{ left: 14, top: 26 }}><div className="c">DR</div><div className="n">Dana Ruiz</div><div className="r">Councillor</div></div>
                  <div className="lp-mc" style={{ left: 126, top: 22 }}><div className="t"><Cal />Council awards the contract</div><div className="s">14 Mar 2026 · 7–2 vote</div></div>
                  <div className="lp-mc" style={{ left: 104, top: 98, width: 186 }}><div className="t"><Doc />Bid evaluation memo</div><div className="q">“Highest on readiness” p. 6</div></div>
                </div>
                <span className="lp-num" style={{ background: '#FDF1DC', color: '#9A5B07' }}>1</span>
                <h3>Put down what you know</h3>
                <p>Add people, organisations, events, claims and sources as cards. Paste or drop images straight onto the board.</p>
              </div>
              <div>
                <div className="lp-vis" aria-hidden="true">
                  <svg width="100%" height="176" style={{ position: 'absolute', inset: 0 }}>
                    <path d="M118 60 C180 60 164 124 220 124" fill="none" stroke="#A9A59B" strokeWidth="1.5" />
                    <path d="M213 120 L221 124 L213 128" fill="none" stroke="#A9A59B" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div className="lp-mc" style={{ left: 16, top: 34, width: 108 }}><div className="t">Interview</div><div className="s">Spoke 3 Mar</div></div>
                  <div className="lp-mc" style={{ left: 210, top: 98, width: 120 }}><div className="t">Waiver signed</div><div className="s">9 Jan 2026</div></div>
                  <span className="lp-el" style={{ left: 170, top: 92 }}>contradicts</span>
                </div>
                <span className="lp-num" style={{ background: '#DDF4F0', color: '#0E7A6D' }}>2</span>
                <h3>Draw the lines</h3>
                <p>Connect two cards and say how they relate: “funded by”, “contradicts”, “occurred before”.</p>
              </div>
              <div>
                <div className="lp-vis" aria-hidden="true">
                  <div className="lp-pills">
                    <span className="lp-pill ver"><Check size={13} strokeWidth={2.4} />Verified</span>
                    <span className="lp-pill all">Alleged</span>
                    <span className="lp-pill hyp">Hypothesis</span>
                    <span className="lp-pill q">Open question</span>
                  </div>
                </div>
                <span className="lp-num" style={{ background: '#FCE4E0', color: '#B23A2B' }}>3</span>
                <h3>Keep track of what’s proven</h3>
                <p>Mark each claim as verified, alleged, a hypothesis or an open question, then filter the board by it.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-band">
          <div className="lp-wrap">
            <h2>Where your boards live</h2>
            <p className="lp-sub">Start in your browser and move later if you want to. You can export a board from one and import it into another.</p>
            <div className="lp-where">
              <div className="lp-wc"><BrowserArt /><div className="lp-wb"><h3>In your browser</h3><p>Open the app and start. Boards are saved on this computer, and nobody else can see them.</p><Link href="/app" className="btn pri sm">Open the app</Link></div></div>
              <div className="lp-wc"><AccountArt /><div className="lp-wb"><h3>In your account</h3><p>Sign in with Google and your boards follow you to every device. {FREE_STORAGE} of storage is free.</p><AccountAction /></div></div>
              <div className="lp-wc"><ServerArt /><div className="lp-wb"><h3>On your own server</h3><p>Run the whole app on your own machine with Docker. Your data never leaves it.</p><a href={SELF_HOST} className="btn sec sm" rel="noopener">Setup guide</a></div></div>
            </div>
          </div>
        </section>

        <section className="lp-band tint" id="pricing">
          <div className="lp-wrap">
            <h2>Free to use. Pay only for storage.</h2>
            <p className="lp-sub">Every plan has every feature.</p>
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

        <section className="lp-band">
          <div className="lp-wrap lp-qa">
            <h2>Questions</h2>
            <div className="lp-faq">
              {QUESTIONS.map(([q, a], n) => (
                <details key={q} open={n === 0}><summary>{q}<ChevronDown size={18} aria-hidden="true" /></summary><p>{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final">
          <div className="lp-wrap">
            <h2>Try it on your own research</h2>
            <p>Start with a blank board, or open an example and change it.</p>
            <div className="lp-ctas"><Link href="/app" className="btn pri lg">Open the app</Link><a href="#examples" className="btn sec lg">Explore an example</a></div>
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
          { '@type': 'FAQPage', mainEntity: QUESTIONS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
        ],
      }} />
    </div>
  );
}
