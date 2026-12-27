'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createInviteClient } from '@/lib/supabase/client';

export function AdminInviteRedirector() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createInviteClient();
    let alive = true;

    const checkInvitation = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive || !user) return;

      const { data, error } = await supabase.rpc('get_my_admin_invitation');
      if (alive && !error && data?.email) {
        router.replace('/admin/accept-invite');
      }
    };

    void checkInvitation();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
        window.setTimeout(() => { void checkInvitation(); }, 0);
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [router]);

  return null;
}
