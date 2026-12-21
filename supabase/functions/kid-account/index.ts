// kid-account: a parent sets a child's 4-digit PIN (creating the child's
// account if needed) or removes the child's login.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import {
  type AdminClient,
  ensureKidAccount,
  errorResponse,
  hashPin,
  loadCaller,
  loadChild,
  PIN_PATTERN,
} from "../_shared/kid.ts";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_pin"), member_id: z.uuid(), pin: z.string().regex(PIN_PATTERN) }),
  z.object({ action: z.literal("remove"), member_id: z.uuid() }),
]);

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_input");
    const admin = ctx.supabaseAdmin as AdminClient;

    try {
      const caller = await loadCaller(admin, ctx.userClaims!.id);
      if (!caller || caller.role !== "parent") return errorResponse(403, "not_parent");
      const child = await loadChild(admin, parsed.data.member_id, caller.household_id);
      if (!child) return errorResponse(404, "child_not_found");

      if (parsed.data.action === "set_pin") {
        await ensureKidAccount(admin, child);
        const { error } = await admin.from("member_secrets").upsert({
          member_id: child.id,
          pin_hash: await hashPin(parsed.data.pin),
          failed_attempts: 0,
          locked_until: null,
        });
        if (error) throw error;
        return Response.json({ ok: true });
      }

      // remove: delete the account (members.user_id becomes null), the PIN and
      // any single-child device of this child.
      if (child.user_id) {
        const { error } = await admin.auth.admin.deleteUser(child.user_id);
        if (error) throw error;
      }
      await admin.from("member_secrets").delete().eq("member_id", child.id);
      await admin
        .from("kid_devices")
        .update({ revoked_at: new Date().toISOString() })
        .eq("member_id", child.id)
        .is("revoked_at", null);
      return Response.json({ ok: true });
    } catch (error) {
      console.error("kid-account failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
