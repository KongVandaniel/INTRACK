import { createClient as createSupabaseClient } from '@supabase/supabase-js';

// Public-key-only client. Its only usable database operations are the narrow
// attendance RPCs explicitly granted to the anon role in the migration.
export function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase public configuration is missing.');
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}
