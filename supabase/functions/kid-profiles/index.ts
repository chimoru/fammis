// kid-profiles: the profiles a kids' device may sign in as. The device token is
// the credential (no user is signed in on the device at this point).
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import { type AdminClient, errorResponse, loadDevice } from "../_shared/kid.ts";

const Body = z.object({ device_token: z.string().min(20).max(200) });

interface ChildRow {
  id: string;
  display_name: string;
  avatar_emoji: string | null;
  avatar: string | null;
  color: string | null;
  sort_order: number;
  member_secrets: { pin_hash: string | null; locked_until: string | null } | null;
}

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_input");
    const admin = ctx.supabaseAdmin as AdminClient;

    try {
      const device = await loadDevice(admin, parsed.data.device_token);
      if (!device) return errorResponse(401, "device_revoked");

      let query = admin
        .from("members")
        .select("id, display_name, avatar_emoji, avatar, color, sort_order, member_secrets(pin_hash, locked_until)")
        .eq("household_id", device.household_id)
        .eq("role", "child")
        .not("user_id", "is", null)
        .order("sort_order")
        .order("created_at");
      if (device.member_id) query = query.eq("id", device.member_id);
      const { data, error } = await query;
      if (error) throw error;

      // Only decoration, so a failure here must not stop the children from signing in.
      const { data: household } = await admin
        .from("households")
        .select("kid_theme")
        .eq("id", device.household_id)
        .maybeSingle();

      const now = Date.now();
      const profiles = (data as unknown as ChildRow[])
        // Shared devices only list children who have a PIN.
        .filter((c) => device.member_id || c.member_secrets?.pin_hash)
        .map((c) => {
          const lockedUntil = c.member_secrets?.locked_until;
          return {
            id: c.id,
            display_name: c.display_name,
            avatar_emoji: c.avatar_emoji,
            avatar: c.avatar,
            color: c.color,
            locked_until: lockedUntil && new Date(lockedUntil).getTime() > now ? lockedUntil : null,
          };
        });

      return Response.json({
        mode: device.member_id ? "single" : "shared",
        device_name: device.name,
        theme: household?.kid_theme ?? null,
        profiles,
      });
    } catch (error) {
      console.error("kid-profiles failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
