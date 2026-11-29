import type { Metadata } from 'next';
import { SITE } from '@/lib/plans';
import { LegalPage } from '../legal';

export const metadata: Metadata = { title: 'Cancellation and refund policy', description: 'How to cancel Askedin Flow Pro and when refunds apply.', alternates: { canonical: '/refund-policy' } };

export default function Refunds() {
  return (
    <LegalPage title="Cancellation and refund policy">
      <h2>Cancelling</h2>
      <p>You can cancel Pro at any time from <b>Settings › Manage billing</b> (Polar’s customer portal). Cancelling stops the next renewal. You keep Pro until the end of the period you’ve already paid for, and then move to the Free plan. Nothing is deleted.</p>

      <h2>Refunds</h2>
      <p>Because every feature is free to try and you can cancel at any time, payments are generally not refundable, including partly used months or the unused part of a yearly plan.</p>
      <p>This doesn’t affect your legal rights. In particular:</p>
      <ul>
        <li><b>EU, EEA and UK customers</b> have a 14-day right to withdraw from a new subscription. Checkout asks for your consent to start the service straight away; if you give it, the right to withdraw ends once the service has started, as the law allows. If you didn’t give that consent, you can withdraw within 14 days for a full refund.</li>
        <li>If you were charged by mistake, charged twice, or the service didn’t work as described and we can’t fix it, we’ll refund you.</li>
        <li>Polar, our merchant of record, may issue a refund within 60 days of a payment to resolve a problem or prevent a dispute.</li>
      </ul>
      <p>To ask for a refund, email <a href={`mailto:${SITE.email}`}>{SITE.email}</a> from your account email with the date of the charge. We reply within 5 working days. Refunds go back to the original payment method through Polar and usually arrive in 5–10 days.</p>

      <h2>Chargebacks</h2>
      <p>Please contact us before disputing a charge; we’ll usually sort it out faster. If a payment is charged back, Pro ends immediately. Your files are not deleted, and you can still export them.</p>
    </LegalPage>
  );
}
