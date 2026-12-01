import type { Metadata } from 'next';
import Link from 'next/link';
import { FREE_STORAGE, PRO_STORAGE, SITE } from '@/lib/plans';
import { LegalPage } from '../legal';

export const metadata: Metadata = { title: 'Terms of service', description: 'The terms for using Askedin Flow and its Pro subscription.', alternates: { canonical: '/terms' } };

export default function Terms() {
  return (
    <LegalPage title="Terms of service">
      <p>These terms apply when you use Askedin Flow at {SITE.url.replace('https://', '')} (“the service”). By using it you agree to them. If you don’t agree, please don’t use the service. You can always run the open-source code yourself instead; that is governed by its software licence, not these terms.</p>

      <h2>1. Who we are</h2>
      <p>Askedin Flow is run by an individual developer based in India (“we”, “us”). Contact: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p>

      <h2>2. Your account</h2>
      <p>You can use the service without an account; your work is then stored only in your browser. To use cloud storage you sign in with a supported provider (currently Google). Keep your sign-in account secure — anyone who controls it can access your projects. You must be at least 16, or the age of digital consent where you live.</p>

      <h2>3. Your content</h2>
      <p>You own everything you put into the service. You give us only the permission needed to store, process and show it back to you (and to people you share a link with). We don’t sell your content, use it for advertising, or train AI models on it. You are responsible for having the right to upload what you upload.</p>

      <h2>4. Acceptable use</h2>
      <p>Don’t use the service to break the law; to store or share material that infringes others’ rights, sexually exploits minors, or is malware; to harass people; or to attack, overload or probe the service. Don’t use it as general file hosting or a content delivery network. We may remove content or suspend accounts that break these rules, and will tell you why unless the law prevents it.</p>

      <h2>5. Plans and storage</h2>
      <p>All features are free. The Free plan includes {FREE_STORAGE} of cloud storage. Pro adds {PRO_STORAGE} of cloud storage and priority email support. Storage counts your projects and uploaded images. If you go over your limit, nothing is deleted or locked: you can still view, rearrange, export and delete everything, but new uploads and growth pause until you’re back under the limit.</p>

      <h2>6. Payments</h2>
      <p>Pro is sold through Dodo Payments (dodopayments.com), which acts as our merchant of record and reseller. Dodo Payments processes your payment, charges any applicable sales tax or VAT, and issues your receipts; its buyer terms also apply to your purchase. Prices are shown in US dollars before tax. Subscriptions renew automatically every month or year until cancelled. If we change the price of your plan, we’ll email you at least 30 days before the change applies to your next renewal, and you can cancel before then.</p>
      <p>Launch prices are honoured for as long as your subscription stays active. If it ends and you subscribe again later, the price at that time applies.</p>

      <h2>7. Cancellation and refunds</h2>
      <p>See our <Link href="/refund-policy">cancellation and refund policy</Link>. In short: cancel anytime, keep Pro until the end of the paid period, and refunds are given where the law requires them.</p>

      <h2>8. Failed payments and chargebacks</h2>
      <p>If a renewal payment fails, Pro stays on for a 14-day grace period while you update your card. After that, your account moves to the Free plan; nothing is deleted. If a payment is disputed or charged back, Pro ends immediately, but your files are not deleted.</p>

      <h2>9. Storage after Pro ends</h2>
      <p>We keep your files for as long as you sign in at least once every 12 months. If you are over the Free limit and haven’t signed in for 12 months, we’ll email you at least 30 days before removing only the uploaded files above the Free limit, newest first. Your projects, cards and text are not removed.</p>

      <h2>10. Deleting your account</h2>
      <p>You can delete your account in Settings. Download everything first if you want to keep a copy. Deletion removes your projects, images and share links from our systems immediately; copies in backups expire within 30 days. Cancel any active subscription before deleting.</p>

      <h2>11. Availability and changes</h2>
      <p>We work to keep the service available and your data safe, but it is provided “as is”, without warranties of uninterrupted or error-free operation. Keep your own exports of anything important. We may change features; if we ever close the service, we’ll give at least 60 days’ notice so you can export everything.</p>

      <h2>12. Liability</h2>
      <p>To the extent the law allows, we are not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim. Nothing in these terms limits liability that can’t be limited by law, or your statutory rights as a consumer.</p>

      <h2>13. Changes to these terms</h2>
      <p>We’ll post changes here and update the date above. For significant changes we’ll email account holders at least 14 days before they take effect.</p>

      <h2>14. Law</h2>
      <p>These terms are governed by the laws of India. If you are a consumer in another country, you also keep the protections of the law where you live, and you can bring a claim in your local courts.</p>
    </LegalPage>
  );
}
