import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck, MailCheck, ArrowLeft, KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { beginAdminSetup, completeAdminSetup } from './actions';
import { AdminInviteRedirector } from '@/components/admin-invite-redirector';
import { AuthEmailConfirmation } from '@/components/auth-email-confirmation';

const messages: Record<string, string> = {
  'not-configured': 'Administrator setup is not configured yet. Contact the project owner.',
  'wrong-email': 'Use the administrator email configured for this installation.',
  'weak-password': 'Choose a password with at least 12 characters.',
  'already-registered': 'This email already has an account. Sign in first, then return here to complete setup.',
  'signup-failed': 'The account could not be created. Check the email and try again.',
  'wrong-account': 'Sign in with the administrator account configured for this installation.',
  'claim-failed': 'Setup could not be completed. The account may already be claimed or email confirmation is still pending.',
};

export default async function AdminSetup({ searchParams }: { searchParams: Promise<{ error?: string; 'check-email'?: string; token_hash?: string; type?: string }> }) {
  const params = await searchParams;

  // Do not consume email tokens on page load. Email link scanners can prefetch
  // pages; the client verifies the one-time token only after a real button click.
  if (
    params.token_hash &&
    (params.type === 'invite' || params.type === 'recovery')
  ) {
    return <AuthEmailConfirmation tokenHash={params.token_hash} type={params.type} />;
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let isActiveAdmin = false;
  if (user) {
    // An invited administrator may arrive here after Supabase verifies the
    // email or password-recovery link. Route that session to invitation
    // acceptance instead of showing the one-time Owner setup form.
    const { data: invitation, error: invitationError } = await supabase.rpc('get_my_admin_invitation');
    if (!invitationError && invitation?.email) {
      redirect('/admin/accept-invite');
    }

    const { data: admin } = await supabase.from('admins').select('id').eq('auth_user_id', user.id).eq('active', true).maybeSingle();
    isActiveAdmin = Boolean(admin);
  }

  return <>
    <AdminInviteRedirector />
    <main className="attendance-wrap">
      <section className="attendance-card" style={{ maxWidth: 460 }}>
        <div className="brand-mark" style={{ margin: '0 auto 18px', width: 44, height: 44 }}>I</div>
        <div style={{ textAlign: 'center' }}>
          <div className="page-title">{isActiveAdmin ? 'INTRACK admin is already active' : 'Set up INTRACK Owner'}</div>
          <p className="subtle" style={{ marginTop: 8 }}>{isActiveAdmin ? 'This signed-in account already has administrator access.' : 'One-time setup for the original Owner account.'}</p>
        </div>
        {isActiveAdmin ? <>
          <div className="notice notice-success" style={{ marginTop: 20 }}>Your administrator account is already configured.</div>
          <div style={{ marginTop: 18 }}><Link className="btn btn-primary" href="/admin" style={{ display: 'flex', justifyContent: 'center' }}>Open admin dashboard</Link></div>
        </> : <>
          {params.error && <div className="notice notice-error" style={{ marginTop: 18 }}>{messages[params.error] || 'Setup could not be completed.'}</div>}
          {params['check-email'] && <div className="notice notice-info" style={{ marginTop: 18 }}><MailCheck size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />Check your inbox and verify your email. Then sign in and return to this page to activate Owner access.</div>}
          {user ? <>
            <div className="notice notice-info" style={{ marginTop: 20 }}>Signed in as <strong>{user.email}</strong>. Complete the one-time Owner claim to open the management workspace.</div>
            <form action={completeAdminSetup} style={{ marginTop: 18 }}><button className="btn btn-primary" style={{ width: '100%', padding: 13 }}><ShieldCheck size={17} /> Complete Owner setup</button></form>
          </> : <form action={beginAdminSetup} style={{ display: 'grid', gap: 15, marginTop: 24 }}>
            <div><label className="label">Owner email</label><input className="field" name="email" type="email" autoComplete="email" required placeholder="Enter your configured Owner email" /></div>
            <div><label className="label">Create password</label><input className="field" name="password" type="password" autoComplete="new-password" minLength={12} required placeholder="At least 12 characters" /></div>
            <p className="subtle" style={{ fontSize: 12, margin: 0 }}><KeyRound size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />This setup is limited to the configured Owner email and can be claimed only once.</p>
            <button className="btn btn-primary" style={{ width: '100%', padding: 13 }}><ShieldCheck size={17} /> Create Owner account</button>
          </form>}
        </>}
        <div style={{ textAlign: 'center', marginTop: 22 }}><Link href="/admin/login" className="subtle" style={{ fontSize: 12, display: 'inline-flex', gap: 6, alignItems: 'center' }}><ArrowLeft size={13} /> Back to admin sign in</Link></div>
      </section>
    </main>
  </>;
}
