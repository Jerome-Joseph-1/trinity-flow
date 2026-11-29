import type { Metadata } from 'next';
import { SITE } from '@/lib/plans';
import { LegalPage } from '../legal';

export const metadata: Metadata = { title: 'Privacy policy', description: 'What Askedin Flow collects, why, where it is stored, and your rights.', alternates: { canonical: '/privacy' } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>We collect as little as possible, use it only to run the service, and never sell it. The data controller is the operator of Askedin Flow, contactable at <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>

      <h2>Without an account</h2>
      <p>Projects and images stay in your browser’s storage on your device. We don’t receive them. Clearing your browser data deletes them, so export anything important.</p>

      <h2>What we collect with an account</h2>
      <ul>
        <li><b>Account details</b> from your sign-in provider (Google): your name, email address and profile picture. Used to identify you and contact you about your account. Legal basis: contract.</li>
        <li><b>Your content</b>: projects, cards and uploaded images, stored so you can use them on any device. Legal basis: contract.</li>
        <li><b>Billing records</b> if you subscribe: plan, status and renewal dates. Polar handles card details and billing addresses; we never see your card number. Legal basis: contract and legal obligations.</li>
        <li><b>Technical logs</b>: IP addresses and request logs kept by our hosting providers for security and debugging, for up to 30 days. Legal basis: legitimate interest in keeping the service secure.</li>
        <li><b>Usage statistics</b>: anonymous page-view counts from Vercel Web Analytics, which uses no cookies and doesn’t identify you.</li>
      </ul>

      <h2>Cookies</h2>
      <p>We set one essential cookie to keep you signed in. There are no advertising or tracking cookies, so there’s no cookie banner.</p>

      <h2>Who processes data for us</h2>
      <ul>
        <li>Vercel (hosting and analytics)</li>
        <li>Neon (database)</li>
        <li>Cloudflare R2 (image storage)</li>
        <li>Google (sign-in)</li>
        <li>Polar and its payment partner Stripe (payments, as merchant of record)</li>
      </ul>
      <p>Some of them process data outside your country, including in the United States, under standard contractual safeguards. Shared links show a board to anyone who has the link until you delete it.</p>

      <h2>How long we keep it</h2>
      <p>Account data and content are kept while your account exists. When you delete your account they are removed immediately from the live service and from backups within 30 days. Billing records are kept by Polar as tax law requires.</p>

      <h2>Your rights</h2>
      <p>You can access, export, correct and delete your data yourself in Settings, and object to or restrict processing by emailing us. Depending on where you live (for example under the GDPR, UK GDPR, or India’s Digital Personal Data Protection Act), you may also complain to your data protection authority. We reply to requests within 30 days.</p>

      <h2>Security</h2>
      <p>Data is encrypted in transit and at rest by our providers. Images are in a private bucket and only reachable through short-lived signed links for their owner, or through a share link you created.</p>

      <h2>Children</h2>
      <p>The service isn’t meant for children under 16, and we don’t knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>We’ll update this page and the date above, and email account holders about significant changes.</p>
    </LegalPage>
  );
}
