import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { billingEnabled, currentPrices } from '@/lib/billing';
import { FREE_STORAGE, PLANS, PRO_STORAGE, SITE } from '@/lib/plans';
import { FAQ, JsonLd, SiteFooter, SiteHeader, launchNote } from '../site';
import { CheckoutNotice, PlanButton } from './buttons';
import '../landing.css';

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
  const saving = Math.round((1 - price.yearly / (price.monthly * 12)) * 100);
  const yes = <Check size={16} strokeWidth={2.4} className="yes" aria-label="Included" />;
  const rows: [string, React.ReactNode, React.ReactNode, React.ReactNode][] = [
    ['Boards and cards', 'Unlimited', 'Unlimited', 'Unlimited'], ['Every feature', yes, yes, yes], ['Cloud storage', FREE_STORAGE, PRO_STORAGE, 'Your own disk'],
    ['Read-only share links', yes, yes, yes], ['Download everything', yes, yes, yes], ['Support', 'Email', 'Priority email', 'GitHub issues'],
  ];
  return (
    <div className="site lp">
      <SiteHeader />
      <main className="lp-wrap pp">
        <section className="pp-h">
          <h1>Pricing</h1>
          <p className="lp-sub">Every plan has every feature. You only pay if you want more cloud storage.</p>
          <CheckoutNotice />
          {!available && <div className="banner" role="status">Pro isn’t available yet and will be released soon. Every feature works on the free plan today.</div>}
        </section>
        <div className="lp-plans">
          <div className="lp-plan"><h3>Free</h3><p className="lp-for">In your browser, or signed in to sync across devices.</p><p className="lp-price">$0</p><p className="lp-alt">Free for good.</p>
            <Link href="/app" className="btn sec">Open the app</Link></div>
          <div className="lp-plan pro"><h3>Pro</h3><p className="lp-for">For large boards, lots of images, or many projects.</p><p className="lp-price">${price.monthly}<small> /month</small></p>
            <p className="lp-alt">or ${price.yearly} a year (${perMonth}/month, {saving}% less). Launch price, kept while you stay subscribed.</p>
            <PlanButton plan="monthly" label="Go Pro monthly" available={available} />
            {available && <PlanButton plan="yearly" label={`Pay yearly · $${price.yearly}`} available secondary />}</div>
          <div className="lp-plan"><h3>Self-hosted</h3><p className="lp-for">On your own server, with your own database and storage.</p><p className="lp-price">$0</p><p className="lp-alt">MIT licensed. Set up with Docker.</p>
            <a href={`${SITE.github}#self-hosting-with-docker`} className="btn sec" rel="noopener">Read the setup guide</a></div>
        </div>
        <table className="pp-cmp">
          <thead><tr><th scope="col"><span className="sr-only">Feature</span></th><th scope="col">Free</th><th scope="col">Pro</th><th scope="col">Self-hosted</th></tr></thead>
          <tbody>{rows.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody>
        </table>
        <p className="lp-small">{launchNote} Prices in US dollars; sales tax or VAT is added at checkout where it applies. Payments are handled by Dodo Payments, our merchant of record.</p>
        <section className="pp-q"><h2>Questions</h2><dl>{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl></section>
      </main>
      <SiteFooter />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }} />
    </div>
  );
}
