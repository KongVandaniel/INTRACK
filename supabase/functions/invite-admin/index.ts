import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://intrack-live.vercel.app",
  "https://intrack-live-git-feature-intrack-v2-platform-danielbytes.vercel.app",
  "http://localhost:3000",
]);

function headersFor(origin: string | null) {
  const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "";
  return {
    ...(allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headersFor(origin),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return new Response("Origin not allowed.", { status: 403 });
  }

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: headersFor(origin) });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const accessToken = authorization.replace(/^Bearer\\s+/i, "").trim();
    if (!accessToken) {
      return json({ error: "Sign in as the Owner to invite administrators." }, 401, origin);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const publishableKey = publishableKeys.default ?? Deno.env.get("SUPABASE_ANON_KEY");
    const secretKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!url || !publishableKey || !secretKey) {
      return json({ error: "The Supabase Auth invitation service is not configured." }, 500, origin);
    }

    const userClient = createClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
    const user = userData.user;
    if (userError || !user || !user.email) {
      return json({ error: "Your session is invalid. Sign in again." }, 401, origin);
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
      return json({ error: "Only the active Owner can invite administrators." }, 403, origin);
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email || email.length > 320 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      return json({ error: "Enter a valid email address." }, 400, origin);
    }

    const { data: existingAdmin, error: existingAdminError } = await adminClient
      .from("admins")
      .select("id, active")
      .ilike("email", email)
      .maybeSingle();
    if (existingAdminError) return json({ error: "Could not check administrator records." }, 500, origin);
    if (existingAdmin) {
      return json({
        error: existingAdmin.active
          ? "This email already has an active administrator account."
          : "This email already has an inactive administrator record. Reactivate that record instead of creating a second one.",
      }, 409, origin);
    }

    const { data: existingIntern, error: internError } = await adminClient
      .from("interns")
      .select("id")
      .ilike("email", email)
      .eq("active", true)
      .maybeSingle();
    if (internError) return json({ error: "Could not check intern records." }, 500, origin);
    if (existingIntern) {
      return json({
        error: "This email is already assigned to an active intern. Use a separate Google account for administrator access.",
      }, 409, origin);
    }

    await adminClient.from("admin_invitations")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lte("expires_at", new Date().toISOString());

    const { data: existingInvite, error: pendingError } = await adminClient
      .from("admin_invitations")
      .select("id")
      .ilike("email", email)
      .eq("status", "pending")
      .maybeSingle();

    if (pendingError) return json({ error: "Could not check pending invitations." }, 500, origin);
    if (existingInvite) {
      return json({ error: "There is already a pending invitation for this email. Use its existing acceptance link or revoke it first." }, 409, origin);
    }

    const { data: userList, error: listError } = await adminClient.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listError) return json({ error: "Could not check existing Google accounts." }, 500, origin);

    const existingUser = userList.users.find(
      (candidate) => candidate.email?.trim().toLowerCase() === email,
    );

    if (existingUser) {
      if (!existingUser.email_confirmed_at) {
        return json({
          error: "This email already has an unverified Supabase account. The recipient must finish verifying that account before the Owner can invite it.",
        }, 409, origin);
      }

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const { error: inviteInsertError } = await adminClient
        .from("admin_invitations")
        .insert({
          email,
          auth_user_id: existingUser.id,
          invited_by: owner.id,
          status: "pending",
          expires_at: expiresAt,
        });

      if (inviteInsertError) {
        return json({ error: "Could not create the Google sign-in invitation." }, 500, origin);
      }

      return json({
        ok: true,
        email,
        expiresAt,
        delivery: "share-link",
        message: "This person already has a verified Supabase account. Share the secure Google acceptance link shown in the Owner panel.",
      }, 200, origin);
    }

    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const { data: invitation, error: invitationError } = await adminClient
      .from("admin_invitations")
      .insert({
        email,
        invited_by: owner.id,
        status: "pending",
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (invitationError || !invitation) {
      return json({ error: "Could not create the administrator invitation." }, 500, origin);
    }

    const redirectTo = new URL("/admin/setup", origin).toString();
    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      redirectTo,
    });

    if (inviteError || !inviteData.user) {
      await adminClient.from("admin_invitations").delete().eq("id", invitation.id);
      const message = inviteError?.message?.toLowerCase().includes("already")
        ? "This email already has a Supabase account. Ask the recipient to sign in with the matching Google account, then send an invitation from their registered account."
        : "Supabase could not send the invitation email. Check Auth email delivery settings and try again.";
      return json({ error: message }, 400, origin);
    }

    const { error: linkError } = await adminClient
      .from("admin_invitations")
      .update({ auth_user_id: inviteData.user.id })
      .eq("id", invitation.id);

    if (linkError) {
      await adminClient.from("admin_invitations").update({ status: "revoked" }).eq("id", invitation.id);
      await adminClient.auth.admin.deleteUser(inviteData.user.id);
      return json({ error: "The invitation email was sent but could not be linked securely. Please revoke it and contact the Owner." }, 500, origin);
    }

    return json({
      ok: true,
      email,
      expiresAt,
      delivery: "email",
      message: "Invitation email sent. The recipient must verify the email and then continue with Google.",
    }, 200, origin);
  } catch (error) {
    console.error("invite-admin failed:", error);
    return json({ error: "The invitation could not be processed. Please try again." }, 500, origin);
  }
});
