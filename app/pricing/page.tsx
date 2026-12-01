import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { billingEnabled, currentPrices } from '@/lib/billing';
import { FREE_STORAGE, PLANS, PRO_STORAGE, SITE } from '@/lib/plans';
import { FAQ, JsonLd, SiteFooter, SiteHeader, launchNote } from '../site';
import { CheckoutNotice, PlanButton } from './buttons';

export const metadata: Metadata = {
  title: 'Pricing',
  description: `Askedin Flow is free and open source. Pro is $${PLANS.monthly.launch}/month for ${PRO_STORAGE} of cloud storage. No feature is paywalled.`,
  alternates: { canonical: '/pricing' },
};
export const revalidate = 3600; // prices come from the payment provider, refreshed hourly

export default async function Pricing() {
  const price = await currentPrices();
  const perMonth = (price.yearly / 12).toFixed(2);
  const available = billingEnabled();
  return (
    <div className="site">
      <SiteHeader />
      <main>
        <section className="band">
          <h1>Pricing</h1>
          <p className="lead">Every feature is free and the code is open source. Pro pays for cloud storage, which keeps the hosted service running.</p>
          <CheckoutNotice />
          {!available && <div className="banner" role="status">Pro isn’t available yet and will be released soon. Every feature works on the free plan today.</div>}
          <div className="plans three">
            <div className="plan"><h2>Free</h2><p className="price">$0</p>
              <ul><li><Check size={16} />Every feature</li><li><Check size={16} />Unlimited projects saved in your browser</li><li><Check size={16} />{FREE_STORAGE} cloud storage with an account</li><li><Check size={16} />Share read-only links</li><li><Check size={16} />Export everything</li></ul>
              <Link href="/app" className="btn sec">Start free</Link></div>
            <div className="plan pro"><h2>Pro monthly</h2><p className="price">${price.monthly}<small>/month</small></p>
              <ul><li><Check size={16} />Everything in Free</li><li><Check size={16} />{PRO_STORAGE} cloud storage</li><li><Check size={16} />Priority email support</li><li><Check size={16} />Cancel anytime</li></ul>
              <PlanButton plan="monthly" label="Go Pro monthly" available={available} /></div>
            <div className="plan pro"><h2>Pro yearly</h2><p className="price">${price.yearly}<small>/year</small></p><p className="muted">${perMonth}/month, billed yearly</p>
              <ul><li><Check size={16} />Everything in Pro monthly</li><li><Check size={16} />About {Math.round((1 - price.yearly / (price.monthly * 12)) * 100)}% less than monthly</li></ul>
              <PlanButton plan="yearly" label="Go Pro yearly" available={available} /></div>
          </div>
          <p className="muted small">{launchNote} Prices in US dollars; sales tax or VAT is added at checkout where it applies. Payments are handled by Dodo Payments, our merchant of record.</p>
          <p className="muted small">Teams are coming soon. Prefer to run it yourself? <a href={SITE.github} rel="noopener">Self-host for free</a>.</p>
        </section>
        <section className="band"><h2>Questions</h2><dl className="faq">{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl></section>
      </main>
      <SiteFooter />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }} />
    </div>
  );
}
