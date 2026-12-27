import { createBrowserClient } from '@supabase/ssr';

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase public configuration is missing.');
  return { url, key };
}

export function createClient() {
  const { url, key } = getConfig();
  return createBrowserClient(url, key);
}

// Supabase invitation verification redirects with tokens in the URL fragment.
// This isolated implicit-flow client consumes that one-time invite response and
// persists the resulting session in the shared @supabase/ssr cookies.
export function createInviteClient() {
  const { url, key } = getConfig();
  return createBrowserClient(url, key, {
    auth: {
      flowType: 'implicit',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}
