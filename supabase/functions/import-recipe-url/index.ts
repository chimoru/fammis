// import-recipe-url: reads the schema.org Recipe (JSON-LD) from a recipe page
// and returns it in the app's format. The app saves it as a draft and opens it
// in the form for review (PLAN.md 7.2). Parents only.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import { type AdminClient, errorResponse, loadCaller } from "../_shared/kid.ts";
import { extractJsonLd, findRecipe, recipeFromJsonLd } from "../_shared/recipeWeb.ts";
import { fetchPublicText, SafeFetchError } from "../_shared/safeFetch.ts";

const Body = z.object({ url: z.string().trim().min(1).max(2000) });

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_url");

    const caller = await loadCaller(ctx.supabaseAdmin as AdminClient, ctx.userClaims!.id);
    if (!caller || caller.role !== "parent") return errorResponse(403, "not_parent");

    try {
      const page = await fetchPublicText(parsed.data.url);
      const node = findRecipe(extractJsonLd(page.text));
      const result = node && recipeFromJsonLd(node, parsed.data.url);
      if (!result) return errorResponse(422, "no_recipe");
      return Response.json(result);
    } catch (error) {
      if (error instanceof SafeFetchError) {
        const status = error.code === "fetch_failed" ? 502 : 400;
        return errorResponse(status, error.code, error.status ? { status: error.status } : {});
      }
      console.error("import-recipe-url failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
