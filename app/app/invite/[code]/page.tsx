import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentUser } from '@/auth';
import { openInvite } from '@/lib/members';
import { signInForInvite, switchAccountForInvite } from '../../../actions';

export const metadata: Metadata = { title: { absolute: 'Invitation · Askedin Flow' }, robots: { index: false } };

// An invite link opens the board only for someone signed in with an address the owner invited.
// Nothing about the board is shown to anyone else, not even its name.
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const [{ code }, user] = await Promise.all([params, currentUser()]);
  const signIn = (label: string, action = signInForInvite) => (
    <form action={action}><input type="hidden" name="code" value={code} /><button className="btn pri lg">{label}</button></form>
  );
  if (!user || user.local) return (
    <Gate title="You’ve been invited to a board">
      <p className="modal-p">Sign in with Google using the email address the invitation was sent to.</p>
      {user?.local ? <p className="modal-p">Invitations need Google sign-in, which this copy of Askedin Flow doesn’t use.</p> : signIn('Sign in with Google')}
    </Gate>
  );
  const result = await openInvite(code, user);
  if ('id' in result) redirect(`/app/p/${result.id}`);
  return result.error === 'invalid' ? (
    <Gate title="This invite link doesn’t work">
      <p className="modal-p">It may have been replaced by a newer link. Ask the person who invited you to send it again.</p>
      <a className="btn sec" href="/app">Go to your boards</a>
    </Gate>
  ) : (
    <Gate title="You need an invite">
      <p className="modal-p">You’re signed in as <b>{user.email}</b>, and this board hasn’t been shared with that address. Ask the owner to invite it, or sign in with the address they invited.</p>
      <div className="gate-a">{signIn('Use another account', switchAccountForInvite)}<a className="btn sec" href="/app">Go to your boards</a></div>
    </Gate>
  );
}

function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="gate"><div className="gate-c"><h1 className="modal-t">{title}</h1>{children}</div></main>;
}
