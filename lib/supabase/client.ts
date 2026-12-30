import {createBrowserClient} from '@supabase/ssr';

function getConfig(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error('Supabase public configuration is missing.');
  return {url,key};
}

export function createClient(){
  const {url,key}=getConfig();
  return createBrowserClient(url,key);
}

// Invitation confirmation and Google sign-in share the same PKCE,
// cookie-backed browser client as the rest of the app. Email token hashes
// are verified explicitly with verifyOtp; OAuth callbacks remain code-based.
export function createInviteClient(){
  return createClient();
}
