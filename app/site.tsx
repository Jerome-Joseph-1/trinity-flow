import Link from 'next/link';
import { HeaderSignIn } from './site-auth';
import { ThemeToggle } from './theme';
import { FREE_STORAGE, LAUNCH_UNTIL, PLANS, PRO_STORAGE, SITE, fmtDate } from '@/lib/plans';

// Shared pieces of the public site (server components, fully static).
export function SiteHeader() {
  return (
    <header className="site-h">
      <Link href="/" className="brand"><img src="/icon.svg" alt="" width={24} height={24} />Askedin Flow</Link>
      <nav aria-label="Main">
        <Link href="/#examples">Examples</Link>
        <Link href="/pricing">Pricing</Link>
        <a href={SITE.github} rel="noopener">GitHub</a>
      </nav>
      <div className="site-h-r">
        <ThemeToggle />
        <HeaderSignIn />
        <Link href="/app" className="btn pri sm">Open the app</Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-f">
      <div className="site-f-b"><Link href="/" className="brand"><img src="/icon.svg" alt="" width={24} height={24} />Askedin Flow</Link>
        <p>An open-source research board for independent researchers. MIT licensed.</p><p>© {new Date().getFullYear()} Askedin Flow</p></div>
      <nav aria-label="Product"><h2>Product</h2><Link href="/#examples">Examples</Link><Link href="/pricing">Pricing</Link><a href={`${SITE.github}#self-hosting-with-docker`} rel="noopener">Self-hosting</a></nav>
      <nav aria-label="Open source"><h2>Open source</h2><a href={SITE.github} rel="noopener">Source code</a><a href={`${SITE.github}/issues`} rel="noopener">Report an issue</a></nav>
      <nav aria-label="Legal"><h2>Company</h2><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/refund-policy">Cancellation and refunds</Link><a href={`mailto:${SITE.email}`}>Contact</a></nav>
    </footer>
  );
}

export const FAQ: [string, string][] = [
  ['Is it really free?', `Yes. Every feature is free. Work stays in your browser without an account, or sign in for ${FREE_STORAGE} of private cloud storage. Pro only adds storage.`],
  ['What does Pro pay for?', `Storage, and nothing else: ${PRO_STORAGE} for your projects and images, kept in sync across devices. No feature is locked behind it.`],
  ['Can I host it myself?', 'Yes, and we encourage it. Askedin Flow is open source. Run it with your own database and storage and it costs you nothing.'],
  ['Who can see my research?', 'Only you. A board is private unless you create a read-only link, which you can delete at any time.'],
  ['Can I get my data out?', 'Yes. Settings › Download everything gives you a zip of every board and image, which you can import into any copy of the app.'],
  ['What happens if I stop paying?', `Pro stays on until the end of the period you paid for, then your account moves to Free (${FREE_STORAGE}). Nothing is deleted. If you’re using more than ${FREE_STORAGE}, every board still opens and you can export, share and delete as usual. New image uploads stop until you’re back under ${FREE_STORAGE}, and text can grow by up to 50 MB more so you’re never cut off mid-note. If a payment fails, Pro stays on for 14 days while you update your card.`],
  ['Is there a team plan?', 'Not yet. Shared boards are next on the list.'],
  ['Can I cancel anytime?', 'Yes, from Manage billing. You keep Pro until the end of the period you’ve paid for.'],
];

export const launchNote = `Launch prices apply to anyone who subscribes before ${fmtDate(LAUNCH_UNTIL)}, and stay the same for as long as you remain subscribed. After that date, new subscriptions cost $${PLANS.monthly.regular}/month or $${PLANS.yearly.regular}/year.`;

export function JsonLd({ data }: { data: object }) {
  // JSON-LD for search engines; < is escaped so text can never close the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
