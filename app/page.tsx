import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { billingEnabled, currentPrices } from '@/lib/billing';
import { FREE_STORAGE, LAUNCH_UNTIL, PLANS, PRO_STORAGE, SITE, fmtDate } from '@/lib/plans';
import { JsonLd, SiteFooter, SiteHeader } from './site';
import { AccountAction } from './site-auth';
import { EXAMPLE_META as EXAMPLES } from '@/lib/examples-meta';
import { HeroBoard } from './hero-board';
import { Features } from './landing-features';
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
          <h1>Put your research on one board</h1>
          <p className="lp-lead">Askedin Flow is a free, open-source board for independent researchers. Add the people, events, claims and sources you’ve found as cards, connect them, and mark what’s been verified.</p>
          <div className="lp-ctas">
            <Link href="/app" className="btn pri lg">Open the app</Link>
            <a href="#featured" className="btn sec lg">See an example</a>
          </div>
          <ul className="lp-facts"><li><Check size={16} strokeWidth={2.4} />No account needed</li><li><Check size={16} strokeWidth={2.4} />Free and open source</li><li><Check size={16} strokeWidth={2.4} />Runs on your own server too</li></ul>
        </section>

        <div className="lp-stage"><div className="lp-wrap wide"><HeroBoard /></div></div>


        <section className="lp-band lp-feat-band" id="featured">
          <div className="lp-wrap">
            <span className="lp-tag" style={{ '--ink': '#5B3BB8' } as React.CSSProperties}><i style={{ background: '#7652D6' }} />Featured example</span>
            <h2>Dyatlov Pass, 1959, on one board</h2>
            <p className="lp-sub">Nine hikers left a warm tent at −25 °C and never came back. Here is the case file, every theory with the evidence for and against it, and what’s verified versus guessed.</p>
            <Link href="/app?example=dyatlov" className="lp-feat">
              <img src="/landing/dyatlov-board.webp" width={2000} height={1107} alt="The Dyatlov Pass board: the route, the tent photo, the timeline of that night and where each of the nine was found" />
              <span className="btn pri lp-feat-go">Open this board<ArrowRight size={16} /></span>
            </Link>
            <ul className="lp-feat-pts">
              <li><b>Timeline</b>From the trek setting out to the last four found in May</li>
              <li><b>Theories</b>Avalanche, infrasound, weapons test, each marked hypothesis or ruled out</li>
              <li><b>Sources</b>The 2021 study, the 2020 inquiry and pages from the case file</li>
            </ul>
          </div>
        </section>

        <section className="lp-band">
          <div className="lp-wrap">
            <h2>Everything you’ve found, in one place</h2>
            <p className="lp-sub">Notes, tabs and spreadsheets hide how facts relate. A board shows it.</p>
            <Features />
          </div>
        </section>

        <section className="lp-band tint" id="examples">
          <div className="lp-wrap">
            <h2>Start from a real story</h2>
            <p className="lp-sub">Each example opens in the app. Change anything; it’s your copy.</p>
            <div className="lp-ex-grid">
              {EXAMPLES.filter((e) => e.landing).map((e) => (
                <Link key={e.slug} className="lp-ex" href={`/app?example=${e.slug}`}>
                  <img src={`/landing/ex-${e.slug}.webp`} width={1200} height={e.h} loading="lazy" alt={`${e.name} board`} />
                  <div className="lp-ex-b">
                    <span className="lp-tag" style={{ '--ink': e.ink } as React.CSSProperties}><i style={{ background: e.dot }} />{e.tag}</span>
                    <h3>{e.name}</h3>
                    <p>{e.text}</p>
                    <span className="btn sec sm lp-go">Open example</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>


        <section className="lp-band">
          <div className="lp-wrap">
            <h2>Your boards stay yours</h2>
            <p className="lp-sub">Choose where they live. Export a board from one place and import it into another whenever you like.</p>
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
            <div className="lp-ctas"><Link href="/app" className="btn pri lg">Open the app</Link><a href="#examples" className="btn sec lg">See an example</a></div>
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
