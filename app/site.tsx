import Link from 'next/link';
import { FREE_STORAGE, LAUNCH_UNTIL, PLANS, PRO_STORAGE, SITE, fmtDate } from '@/lib/plans';

// Shared pieces of the public site (server components, fully static).
export function SiteHeader() {
  return (
    <header className="site-h">
      <Link href="/" className="brand"><img src="/icon.svg" alt="" width={24} height={24} />Askedin Flow</Link>
      <nav aria-label="Main">
        <Link href="/pricing">Pricing</Link>
        <a href={SITE.github} rel="noopener">GitHub</a>
        <Link href="/app" className="btn pri sm">Open the app</Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-f">
      <span>© {new Date().getFullYear()} Askedin Flow</span>
      <nav aria-label="Legal">
        <Link href="/pricing">Pricing</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link>
        <Link href="/refund-policy">Cancellation and refunds</Link><a href={SITE.github} rel="noopener">Source code</a><a href={`mailto:${SITE.email}`}>Contact</a>
      </nav>
    </footer>
  );
}

export const FAQ: [string, string][] = [
  ['Is it really free?', `Yes. Every feature is free. Work stays in your browser without an account, or sign in for ${FREE_STORAGE} of private cloud storage. Pro only adds storage.`],
  ['What does Pro pay for?', `Storage, and nothing else: ${PRO_STORAGE} for your projects and images, kept in sync across devices. No feature is locked behind it.`],
  ['Can I host it myself?', 'Yes, and we encourage it. Askedin Flow is open source. Run it with your own database and storage and it costs you nothing.'],
  ['Who can see my research?', 'Only you. Projects are private unless you share a read-only link, and you can delete that link at any time.'],
  ['Can I get my data out?', 'Always. Settings › Download everything gives you a zip of every project and image, readable without the app and importable into a self-hosted copy.'],
  ['What happens if I stop paying?', `Nothing is deleted or locked. If you’re over the free ${FREE_STORAGE}, you can still open, export and delete everything; new uploads pause until you’re under the limit.`],
  ['Is there a team plan?', 'Not yet. Teams are coming soon, so you can research together on shared boards.'],
  ['Can I cancel anytime?', 'Yes, from Manage billing. You keep Pro until the end of the period you’ve paid for.'],
];

export const launchNote = `Launch prices apply to anyone who subscribes before ${fmtDate(LAUNCH_UNTIL)}, and stay the same for as long as you remain subscribed. After that date, new subscriptions cost $${PLANS.monthly.regular}/month or $${PLANS.yearly.regular}/year.`;

export function JsonLd({ data }: { data: object }) {
  // JSON-LD for search engines; < is escaped so text can never close the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
