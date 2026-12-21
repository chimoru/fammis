// kid-device-register: a parent turns the current device into a kids' device.
//   mode "single": one child's device, opens directly without PIN
//   mode "shared": profile picker + PIN for every child with a PIN
// Returns a random device token. Only its SHA-256 hash is stored.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import {
  type AdminClient,
  ensureKidAccount,
  errorResponse,
  hashDeviceToken,
  loadCaller,
  loadChild,
  randomToken,
} from "../_shared/kid.ts";

const Body = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("single"), member_id: z.uuid(), name: z.string().trim().min(1).max(60) }),
  z.object({ mode: z.literal("shared"), name: z.string().trim().min(1).max(60) }),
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

      let memberId: string | null = null;
      if (parsed.data.mode === "single") {
        const child = await loadChild(admin, parsed.data.member_id, caller.household_id);
        if (!child) return errorResponse(404, "child_not_found");
        await ensureKidAccount(admin, child);
        memberId = child.id;
      }

      const token = randomToken(32);
      const { data: device, error } = await admin
        .from("kid_devices")
        .insert({
          household_id: caller.household_id,
          token_hash: await hashDeviceToken(token),
          name: parsed.data.name,
          member_id: memberId,
          created_by: caller.id,
        })
        .select("id")
        .single();
      if (error) throw error;

      return Response.json({ token, id: device.id, mode: parsed.data.mode });
    } catch (error) {
      console.error("kid-device-register failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
