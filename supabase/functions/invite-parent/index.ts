// invite-parent: lets a parent invite another adult to the household.
// Sends a Supabase invite email and creates the parent member row linked to
// the new auth user. Only callers who are parents may use it.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";

const InviteBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  display_name: z.string().trim().min(1).max(40),
  // Where the invite link should land (must be in Auth → URL Configuration allow list).
  redirect_to: z.url(),
});

function errorResponse(status: number, error: string, message?: string) {
  return Response.json({ error, message }, { status });
}

export default {
  // auth: 'user' verifies the caller's JWT. CORS and OPTIONS are handled by withSupabase.
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return errorResponse(405, "method_not_allowed");
    }

    const parsed = InviteBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return errorResponse(400, "invalid_input", parsed.error.message);
    }
    const { email, display_name, redirect_to } = parsed.data;

    const callerId = ctx.userClaims?.id;
    if (!callerId) {
      return errorResponse(401, "not_authenticated");
    }

    // Look up the caller's membership with the admin client (bypasses RLS).
    const { data: caller, error: callerError } = await ctx.supabaseAdmin
      .from("members")
      .select("household_id, role")
      .eq("user_id", callerId)
      .maybeSingle();
    if (callerError) {
      console.error("Failed to load caller", callerError);
      return errorResponse(500, "server_error");
    }
    if (!caller || caller.role !== "parent") {
      return errorResponse(403, "not_parent");
    }

    // Send the invite. This also creates the auth user, or sends the email again to an
    // invited user who has not accepted yet (same user id as the first time).
    const { data: invited, error: inviteError } = await ctx.supabaseAdmin.auth
      .admin.inviteUserByEmail(email, { redirectTo: redirect_to });
    if (inviteError || !invited?.user) {
      console.error("Invite failed", inviteError?.code, inviteError?.message);
      switch (inviteError?.code) {
        case "email_exists":
        case "user_already_exists":
          return errorResponse(409, "email_exists");
        case "over_email_send_rate_limit":
          return errorResponse(429, "rate_limited");
        case "email_address_not_authorized":
          return errorResponse(422, "email_not_authorized");
        default:
          return errorResponse(500, "invite_failed");
      }
    }

    // Invited again: the member already exists. Keep the user, or the new link stops working.
    const { data: existing, error: existingError } = await ctx.supabaseAdmin
      .from("members")
      .select()
      .eq("user_id", invited.user.id)
      .maybeSingle();
    if (existingError) {
      console.error("Failed to look up invited member", existingError);
      return errorResponse(500, "server_error");
    }
    if (existing) {
      return existing.household_id === caller.household_id
        ? Response.json({ member: existing })
        : errorResponse(409, "email_exists");
    }

    // A parent with this name whose account is gone gets the new account, not a second row.
    const { data: unlinked, error: unlinkedError } = await ctx.supabaseAdmin
      .from("members")
      .select("id")
      .eq("household_id", caller.household_id)
      .eq("role", "parent")
      .eq("display_name", display_name)
      .is("user_id", null)
      .limit(1)
      .maybeSingle();
    if (unlinkedError) {
      console.error("Failed to look up unlinked parent", unlinkedError);
    }

    // Link or create the parent member in the caller's household.
    const members = ctx.supabaseAdmin.from("members");
    const { data: member, error: memberError } = await (unlinked
      ? members.update({ user_id: invited.user.id }).eq("id", unlinked.id)
      : members.insert({
        household_id: caller.household_id,
        user_id: invited.user.id,
        display_name,
        role: "parent",
        sort_order: 0,
      }))
      .select()
      .single();
    if (memberError) {
      console.error("Failed to save member, removing invited user", memberError);
      await ctx.supabaseAdmin.auth.admin.deleteUser(invited.user.id);
      return errorResponse(500, "server_error");
    }

    return Response.json({ member });
  }),
};
