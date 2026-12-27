'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, LockKeyhole } from 'lucide-react';
import { createInviteClient } from '@/lib/supabase/client';

type InviteState = 'checking' | 'ready' | 'signed-out' | 'invalid';

export function AdminInviteAcceptance() {
  const router = useRouter();
  const [state, setState] = useState<InviteState>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const supabase = createInviteClient();
    let alive = true;

    const loadInvite = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) {
        setState('signed-out');
        return;
      }

      const { data, error: inviteError } = await supabase.rpc('get_my_admin_invitation');
      if (!alive) return;
      if (inviteError || !data?.email) {
        setState('invalid');
        return;
      }

      setEmail(data.email);
      setState('ready');
    };

    void loadInvite();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
        window.setTimeout(() => { void loadInvite(); }, 0);
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Choose a password with at least 12 characters.');
      return;
    }

    setSubmitting(true);
    const supabase = createInviteClient();
    const { error: passwordError } = await supabase.auth.updateUser({ password });
    if (passwordError) {
      setError(passwordError.message);
      setSubmitting(false);
      return;
    }

    const { error: acceptError } = await supabase.rpc('accept_admin_invitation');
    if (acceptError) {
      setError(acceptError.message);
      setSubmitting(false);
      return;
    }

    router.replace('/admin');
    router.refresh();
  }

  return (
    <main className="attendance-wrap">
      <section className="attendance-card" style={{ maxWidth: 460 }}>
        <div className="brand-mark" style={{ margin: '0 auto 18px', width: 44, height: 44 }}>I</div>
        <div style={{ textAlign: 'center' }}>
          <div className="page-title">Accept INTRACK invitation</div>
          <p className="subtle" style={{ marginTop: 8 }}>Your Owner-approved invitation gives this email administrator access.</p>
        </div>

        {state === 'checking' && <div className="notice notice-info" style={{ marginTop: 20 }}>Checking your invitation…</div>}
        {state === 'signed-out' && (
          <div className="notice notice-error" style={{ marginTop: 20 }}>
            This page needs the secure session from your invitation email. Open the original invitation link again, preferably in the same browser.
          </div>
        )}
        {state === 'invalid' && (
          <div className="notice notice-error" style={{ marginTop: 20 }}>
            No valid pending invitation was found for this signed-in account. Ask the INTRACK Owner to send a new invitation.
          </div>
        )}
        {state === 'ready' && (
          <>
            <div className="notice notice-info" style={{ marginTop: 20 }}>Invitation for <strong>{email}</strong></div>
            <form onSubmit={accept} style={{ display: 'grid', gap: 14, marginTop: 20 }}>
              <div>
                <label className="label" htmlFor="admin-invite-password">Create your password</label>
                <input id="admin-invite-password" className="field" type="password" minLength={12} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required placeholder="At least 12 characters" />
              </div>
              {error && <div className="notice notice-error">{error}</div>}
              <button className="btn btn-primary" type="submit" disabled={submitting} style={{ padding: 13 }}>
                <ShieldCheck size={16} /> {submitting ? 'Activating…' : 'Accept invitation and activate admin'}
              </button>
            </form>
            <p className="subtle" style={{ fontSize: 11, marginTop: 14 }}><LockKeyhole size={12} style={{ display: 'inline', marginRight: 5 }} />Your password is private to your account. Do not share it with the Owner.</p>
          </>
        )}
        <div style={{ textAlign: 'center', marginTop: 22 }}>
          <Link href="/admin/login" className="subtle" style={{ fontSize: 12 }}>Back to admin sign in</Link>
        </div>
      </section>
    </main>
  );
}
