// kid-login: signs a child in on a kids' device.
//   single-child device: the device token is enough
//   shared device: device token + member_id + 4-digit PIN; 5 wrong PINs lock
//   the profile for 5 minutes
// Returns a one-time hashed token; the app calls
// supabase.auth.verifyOtp({ token_hash, type: 'magiclink' }) to get a session.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import {
  type AdminClient,
  ensureKidAccount,
  errorResponse,
  LOCK_MINUTES,
  loadChild,
  loadDevice,
  MAX_PIN_ATTEMPTS,
  verifyPin,
} from "../_shared/kid.ts";

const Body = z.object({
  device_token: z.string().min(20).max(200),
  member_id: z.uuid().optional(),
  pin: z.string().max(10).optional(),
});

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_input");
    const admin = ctx.supabaseAdmin as AdminClient;
    const { device_token, member_id, pin } = parsed.data;

    try {
      const device = await loadDevice(admin, device_token);
      if (!device) return errorResponse(401, "device_revoked");

      const targetId = device.member_id ?? member_id;
      if (!targetId) return errorResponse(400, "invalid_input");
      if (device.member_id && member_id && member_id !== device.member_id) {
        return errorResponse(403, "wrong_device");
      }

      const child = await loadChild(admin, targetId, device.household_id);
      if (!child) return errorResponse(404, "child_not_found");

      // Shared device: check the PIN.
      if (!device.member_id) {
        const { data: secrets, error } = await admin
          .from("member_secrets")
          .select("pin_hash, failed_attempts, locked_until")
          .eq("member_id", child.id)
          .maybeSingle();
        if (error) throw error;
        if (!secrets?.pin_hash || !child.user_id) return errorResponse(403, "no_pin");

        if (secrets.locked_until && new Date(secrets.locked_until).getTime() > Date.now()) {
          return errorResponse(423, "locked", { locked_until: secrets.locked_until });
        }

        if (!pin || !(await verifyPin(pin, secrets.pin_hash))) {
          const attempts = secrets.failed_attempts + 1;
          if (attempts >= MAX_PIN_ATTEMPTS) {
            const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
            await admin
              .from("member_secrets")
              .update({ failed_attempts: 0, locked_until: lockedUntil })
              .eq("member_id", child.id);
            return errorResponse(423, "locked", { locked_until: lockedUntil });
          }
          await admin.from("member_secrets").update({ failed_attempts: attempts }).eq("member_id", child.id);
          return errorResponse(401, "wrong_pin", { attempts_left: MAX_PIN_ATTEMPTS - attempts });
        }

        await admin
          .from("member_secrets")
          .update({ failed_attempts: 0, locked_until: null })
          .eq("member_id", child.id);
      }

      const userId = await ensureKidAccount(admin, child);
      const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId);
      if (userError || !userData.user?.email) throw userError ?? new Error("Kid user has no email");

      // generateLink does not send any email; it only returns the token.
      const { data: link, error: linkError } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: userData.user.email,
      });
      if (linkError || !link.properties?.hashed_token) throw linkError ?? new Error("No hashed_token");

      await admin.from("kid_devices").update({ last_used_at: new Date().toISOString() }).eq("id", device.id);

      return Response.json({ token_hash: link.properties.hashed_token });
    } catch (error) {
      console.error("kid-login failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
