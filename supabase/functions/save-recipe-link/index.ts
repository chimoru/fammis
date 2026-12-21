// save-recipe-link: "Klistra in länk till Instagram-recept". Appends the link
// as a new line to new-instagram-links.txt in the Drive inbox folder, where an
// AI assistant later turns the links into recipe JSON files.
//
// The service account cannot create files in a personal Drive, but it can
// change a file the owner created, so the text file is created once by hand
// (docs/google-drive-setup.md). Any parent in the household can add links.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import { driveFromEnv, GoogleError, inboxFolderId } from "../_shared/google.ts";
import { type AdminClient, errorResponse } from "../_shared/kid.ts";

export const LINKS_FILE_NAME = "new-instagram-links.txt";
const Body = z.object({ url: z.url({ protocol: /^https?$/ }).max(2000) });

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(400, "invalid_url");
    const admin = ctx.supabaseAdmin as AdminClient;

    const { data: caller } = await admin
      .from("members")
      .select("display_name, role")
      .eq("user_id", ctx.userClaims!.id)
      .maybeSingle();
    if (!caller || caller.role !== "parent") return errorResponse(403, "not_parent");

    try {
      const drive = await driveFromEnv();
      const children = await drive.listChildren(inboxFolderId());
      const file = children.find((f) => f.name.toLowerCase() === LINKS_FILE_NAME);
      if (!file) return errorResponse(409, "links_file_missing");
      if (file.mimeType.startsWith("application/vnd.google-apps")) return errorResponse(409, "links_file_wrong_type");

      const current = new TextDecoder().decode(await drive.download(file.id, 1_000_000));
      const when = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Europe/Stockholm",
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date());
      const line = `${when} · ${caller.display_name} · ${parsed.data.url.replace(/\s+/g, "")}\n`;
      const content = current.length && !current.endsWith("\n") ? `${current}\n${line}` : current + line;
      await drive.updateContent(file.id, content);

      return Response.json({ ok: true });
    } catch (error) {
      if (error instanceof GoogleError) {
        console.error("save-recipe-link Google error", error.message);
        return errorResponse(error.code === "not_configured" ? 503 : 502, `google_${error.code}`);
      }
      console.error("save-recipe-link failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};
