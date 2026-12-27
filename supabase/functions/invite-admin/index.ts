import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const APP_URL = "https://intrack-live.vercel.app";

const corsHeaders = {
  "Access-Control-Allow-Origin": APP_URL,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "").trim();
    if (!accessToken) return json({ error: "Sign in as the Owner to invite administrators." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const publishableKey = publishableKeys.default ?? Deno.env.get("SUPABASE_ANON_KEY");
    const secretKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!url || !publishableKey || !secretKey) {
      return json({ error: "The Supabase Auth invitation service is not configured." }, 500);
    }

    const userClient = createClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
    const user = userData.user;
    if (userError || !user || !user.email) {
      return json({ error: "Your session is invalid. Sign in again." }, 401);
    }

    const adminClient = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });

    const { data: owner, error: ownerError } = await adminClient
      .from("admins")
      .select("id, role, active")
      .eq("auth_user_id", user.id)
      .eq("active", true)
      .maybeSingle();

    if (ownerError || !owner || owner.role !== "owner") {
      return json({ error: "Only the original Owner can invite administrators." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Enter a valid email address." }, 400);
    }

    const { data: existingAdmin, error: existingAdminError } = await adminClient
      .from("admins").select("id").eq("email", email).maybeSingle();
    if (existingAdminError) return json({ error: "Could not check administrator records." }, 500);
    if (existingAdmin) return json({ error: "This email already has an administrator account." }, 409);

    await adminClient.from("admin_invitations")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lte("expires_at", new Date().toISOString());

    const { data: existingInvite } = await adminClient
      .from("admin_invitations")
      .select("id")
      .eq("email", email)
      .eq("status", "pending")
      .maybeSingle();

    if (existingInvite) {
      return json({ error: "There is already a pending invitation for this email." }, 409);
    }

    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const { data: invitation, error: invitationError } = await adminClient
      .from("admin_invitations")
      .insert({ email, invited_by: owner.id, status: "pending", expires_at: expiresAt })
      .select("id")
      .single();

    if (invitationError || !invitation) {
      return json({ error: "Could not create the administrator invitation." }, 500);
    }

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo: APP_URL + "/admin/setup",
    });

    if (inviteError || !inviteData.user) {
      await adminClient.from("admin_invitations").delete().eq("id", invitation.id);
      const message = inviteError?.message?.toLowerCase().includes("already")
        ? "This email already has a Supabase account. Ask the person to contact the Owner before inviting them."
        : "Supabase could not send the invitation email. Check Auth email delivery settings and try again.";
      return json({ error: message }, 400);
    }

    const { error: linkError } = await adminClient
      .from("admin_invitations")
      .update({ auth_user_id: inviteData.user.id })
      .eq("id", invitation.id);

    if (linkError) {
      await adminClient.from("admin_invitations").update({ status: "revoked" }).eq("id", invitation.id);
      await adminClient.auth.admin.deleteUser(inviteData.user.id);
      return json({ error: "The invitation was sent but could not be linked securely. Please contact support." }, 500);
    }

    return json({ ok: true, email, expiresAt });
  } catch (_error) {
    return json({ error: "The invitation could not be processed. Please try again." }, 500);
  }
});
