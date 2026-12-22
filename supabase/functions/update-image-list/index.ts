// update-image-list: rewrites missing-images.txt in the Drive inbox folder with
// the recipes that came from a link and have no image (_shared/missingImages.ts).
// The app calls it in the background after a recipe is saved or deleted.
// Parents only.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { driveFromEnv, GoogleError, inboxFolderId } from "../_shared/google.ts";
import { type AdminClient, errorResponse, loadCaller } from "../_shared/kid.ts";
import { updateImageList } from "../_shared/missingImages.ts";

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const admin = ctx.supabaseAdmin as AdminClient;

    try {
      const caller = await loadCaller(admin, ctx.userClaims!.id);
      if (!caller || caller.role !== "parent") return errorResponse(403, "not_parent");

      const problem = await updateImageList(admin, await driveFromEnv(), inboxFolderId(), caller.household_id);
      return problem ? errorResponse(409, problem) : Response.json({ ok: true });
    } catch (error) {
      if (error instanceof GoogleError) {
        console.error("update-image-list Google error", error.message);
        return errorResponse(error.code === "not_configured" ? 503 : 502, `google_${error.code}`);
      }
      console.error("update-image-list failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
