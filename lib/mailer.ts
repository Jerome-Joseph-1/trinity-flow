/**
 * Sending email. Invites are sent through whichever mailer is configured; for now that is none, and the
 * owner shares the invite link themselves. To add one, implement Mailer and return it from `mailer()`.
 */
export type InviteMail = { to: string; from: { name: string; email: string }; board: string; link: string; role: 'editor' | 'viewer' };
export type Mailer = { sendInvite(mail: InviteMail): Promise<{ sent: boolean }> };

export const disabledMailer: Mailer = { sendInvite: async () => ({ sent: false }) };

export const mailer = (): Mailer => disabledMailer;
