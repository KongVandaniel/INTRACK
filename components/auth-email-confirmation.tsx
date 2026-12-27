'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, MailCheck } from 'lucide-react';
import { createInviteClient } from '@/lib/supabase/client';

type ConfirmationType = 'invite' | 'recovery';

export function AuthEmailConfirmation({
  tokenHash,
  type,
}: {
  tokenHash: string;
  type: ConfirmationType;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirmEmail() {
    if (busy) return;
    setBusy(true);
    setError('');

    const supabase = createInviteClient();
    const { data, error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });

    if (verifyError || !data.session) {
      setError(
        verifyError?.message ||
        'This confirmation link is invalid or has already been used. Ask the INTRACK Owner to send a fresh link.'
      );
      setBusy(false);
      return;
    }

    router.replace('/admin/accept-invite');
    router.refresh();
  }

  return (
    <main className="attendance-wrap">
      <section className="attendance-card" style={{ maxWidth: 460 }}>
        <div className="brand-mark" style={{ margin: '0 auto 18px', width: 44, height: 44 }}>I</div>
        <div style={{ textAlign: 'center' }}>
          <div className="page-title">Confirm your INTRACK email</div>
          <p className="subtle" style={{ marginTop: 8 }}>
            Continue to securely verify this invitation and set up your administrator account.
          </p>
        </div>
        <div className="notice notice-info" style={{ marginTop: 20 }}>
          <MailCheck size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />
          Your email link is ready. Press the button below once to continue.
        </div>
        {error && <div className="notice notice-error" style={{ marginTop: 16 }}>{error}</div>}
        <button
          className="btn btn-primary"
          type="button"
          disabled={busy}
          onClick={confirmEmail}
          style={{ width: '100%', padding: 13, marginTop: 20 }}
        >
          <ShieldCheck size={17} /> {busy ? 'Verifying…' : 'Verify email and continue'}
        </button>
        <p className="subtle" style={{ textAlign: 'center', fontSize: 11, marginTop: 16 }}>
          This button verifies the one-time link only after you press it.
        </p>
      </section>
    </main>
  );
}
