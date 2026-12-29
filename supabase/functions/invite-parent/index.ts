// invite-parent: lets a parent invite another adult to the household.
// Sends a Supabase invite email and creates the parent member row linked to
// the new auth user. With member_id it sends a new invite to someone who has not
// joined yet; action "remove" takes back such an invite. Only parents may use it.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";

const InviteBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  display_name: z.string().trim().min(1).max(40),
  // Where the invite link should land (must be in Auth → URL Configuration allow list).
  redirect_to: z.url(),
  // Set when a pending member is invited again.
  member_id: z.uuid().optional(),
});

const RemoveBody = z.object({ action: z.literal("remove"), member_id: z.uuid() });

function errorResponse(status: number, error: string, message?: string) {
  return Response.json({ error, message }, { status });
}

export default {
  // auth: 'user' verifies the caller's JWT. CORS and OPTIONS are handled by withSupabase.
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return errorResponse(405, "method_not_allowed");
    }

    const parsed = z.union([RemoveBody, InviteBody]).safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return errorResponse(400, "invalid_input", parsed.error.message);
    }
    const body = parsed.data;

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

    // The pending member to invite again or remove. Never someone who has already joined.
    let pending: { id: string; user_id: string | null; email?: string } | null = null;
    if (body.member_id) {
      const { data: target, error: targetError } = await ctx.supabaseAdmin
        .from("members")
        .select("id, user_id")
        .eq("id", body.member_id)
        .eq("household_id", caller.household_id)
        .eq("role", "parent")
        .maybeSingle();
      if (targetError) {
        console.error("Failed to load invited member", targetError);
        return errorResponse(500, "server_error");
      }
      if (!target) return errorResponse(404, "invite_not_found");
      pending = target;
      if (target.user_id) {
        const { data, error } = await ctx.supabaseAdmin.auth.admin.getUserById(target.user_id);
        if (error || !data.user) {
          console.error("Failed to load invited user", error);
          return errorResponse(500, "server_error");
        }
        if (data.user.email_confirmed_at) return errorResponse(409, "already_joined");
        pending = { ...target, email: data.user.email };
      }
    }

    if ("action" in body) {
      // The account first: its invite link stops working at once.
      if (pending!.user_id) {
        const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(pending!.user_id);
        if (error) {
          console.error("Failed to delete invited user", error);
          return errorResponse(500, "server_error");
        }
      }
      const { error } = await ctx.supabaseAdmin.from("members").delete().eq("id", pending!.id);
      if (error) {
        console.error("Failed to delete invited member", error);
        return errorResponse(500, "server_error");
      }
      return Response.json({ ok: true });
    }

    const { display_name, redirect_to } = body;
    const email = pending?.email ?? body.email;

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

    // Create the parent member in the caller's household, or link the pending one.
    const members = ctx.supabaseAdmin.from("members");
    const { data: member, error: memberError } = await (pending
      ? members.update({ user_id: invited.user.id }).eq("id", pending.id).is("user_id", null)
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
