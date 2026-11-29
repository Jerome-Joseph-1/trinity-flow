import type { Metadata } from 'next';
import Link from 'next/link';
import { Cloud, Code2, Download, HardDrive, Link2, Lock, Users } from 'lucide-react';
import { FREE_STORAGE, PLANS, PRO_STORAGE, SITE } from '@/lib/plans';
import { FAQ, JsonLd, SiteFooter, SiteHeader, launchNote } from './site';

export const metadata: Metadata = {
  title: { absolute: 'Askedin Flow · An open-source research board for independent researchers' },
  description: 'Collect notes, sources, documents and images, lay them out on a board and connect them. Free and open source; pay only if you want cloud storage.',
  alternates: { canonical: '/' },
};

const steps = [
  ['Collect', 'Add people, organizations, events, claims, sources, documents and images as cards. Paste or drop images straight onto the board.'],
  ['Connect', 'Drag from one card to another and name the link: “funded by”, “contradicts”, “occurred before”.'],
  ['Check', 'Mark every claim as verified, alleged, hypothesis or open question, so nothing reads as more certain than it is.'],
];

export default function Landing() {
  return (
    <div className="site">
      <SiteHeader />
      <main>
        <section className="hero">
          <h1>A research board for following a story</h1>
          <p className="lead">Askedin Flow is a free, open-source workspace for independent researchers. Put your notes, sources, documents and images on one board and see how they connect.</p>
          <div className="row-start">
            <Link href="/app" className="btn pri lg">Try it free</Link>
            <a href={SITE.github} className="btn sec lg" rel="noopener"><Code2 size={16} />View on GitHub</a>
          </div>
          <p className="muted">No account needed. Built for one person today; teams are coming soon.</p>
          <img className="shot" src="/landing/board.png" width={1440} height={900} alt="An Askedin Flow board mapping the Stuxnet investigation: cards for people, events, claims and sources joined by labelled connections." />
        </section>

        <section className="band">
          <h2>How it works</h2>
          <ol className="steps">{steps.map(([t, d], i) => <li key={t}><span>{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </section>

        <section className="band two-col">
          <div>
            <h2>Private by default, yours to keep</h2>
            <ul className="ticks">
              <li><HardDrive size={18} /><span><b>Works without an account.</b> Projects stay in your browser and never touch our servers.</span></li>
              <li><Cloud size={18} /><span><b>Cloud sync when you want it.</b> Sign in for {FREE_STORAGE} of private storage across devices.</span></li>
              <li><Lock size={18} /><span><b>Only you can see it.</b> Share a read-only link when you choose, and delete it whenever you like.</span></li>
              <li><Download size={18} /><span><b>Take everything with you.</b> Download every project and image as a zip at any time.</span></li>
            </ul>
          </div>
          <div>
            <h2>Open source. Pay only for storage.</h2>
            <p>Every feature is free. The code is public, so you can read it, change it and run it on your own server for nothing. If you’d rather not, Pro is a small fee for {PRO_STORAGE} of cloud storage that keeps all your projects safe and in sync.</p>
            <p><Users size={16} className="inline-ic" /> <b>Teams are coming soon.</b> Shared boards for research together, where cloud storage matters most.</p>
            <a href={SITE.github} rel="noopener">Self-host from GitHub →</a>
          </div>
        </section>

        <section className="band" id="pricing">
          <h2>Pricing</h2>
          <div className="plans">
            <div className="plan"><h3>Free</h3><p className="price">$0</p><ul><li>Every feature</li><li>Unlimited projects in your browser</li><li>{FREE_STORAGE} cloud storage with an account</li><li>Export everything</li></ul><Link href="/app" className="btn sec">Start free</Link></div>
            <div className="plan pro"><h3>Pro</h3><p className="price">${PLANS.monthly.launch}<small>/month</small></p><p className="muted">or ${PLANS.yearly.launch}/year</p><ul><li>Everything in Free</li><li>{PRO_STORAGE} cloud storage</li><li>Priority email support</li></ul><Link href="/pricing" className="btn pri">See plans</Link></div>
          </div>
          <p className="muted small">{launchNote}</p>
        </section>

        <section className="band">
          <h2>Questions</h2>
          <dl className="faq">{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
        </section>

        <section className="band cta"><h2>Start your next board</h2><Link href="/app" className="btn pri lg">Try it free</Link><p className="muted"><Link2 size={14} className="inline-ic" /> Open source on <a href={SITE.github} rel="noopener">GitHub</a></p></section>
      </main>
      <SiteFooter />
      <JsonLd data={{
        '@context': 'https://schema.org', '@graph': [
          {
            '@type': 'SoftwareApplication', name: 'Askedin Flow', url: SITE.url, applicationCategory: 'ProductivityApplication', operatingSystem: 'Web',
            description: 'An open-source research board for independent researchers.',
            offers: [
              { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
              { '@type': 'Offer', name: 'Pro (monthly)', price: String(PLANS.monthly.launch), priceCurrency: 'USD' },
              { '@type': 'Offer', name: 'Pro (yearly)', price: String(PLANS.yearly.launch), priceCurrency: 'USD' },
            ],
          },
          { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
        ],
      }} />
    </div>
  );
}
