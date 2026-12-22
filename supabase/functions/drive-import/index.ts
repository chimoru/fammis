// drive-import: "Hämta nya recept" (PLAN.md 7.6). Reads recipe JSON files
// (appendix A format) from the Drive inbox folder, validates them, imports each
// one as a draft (with its image if there is one), and moves the files to the
// subfolder "Importerat", or to "Fel" when validation fails. It also attaches
// images made for existing recipes and rewrites missing-images.txt
// (_shared/missingImages.ts).
//
// Called by a parent (JWT). It can also be called later by pg_cron with the
// secret key and { household_id } (auth mode "secret").
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import { driveFromEnv, type DriveFile, FOLDER_MIME, GoogleError, inboxFolderId } from "../_shared/google.ts";
import { type AdminClient, errorResponse, loadCaller } from "../_shared/kid.ts";
import { attachRecipeImages, IMAGE_TYPES, IMAGES_FILE_NAME, updateImageList } from "../_shared/missingImages.ts";
import { parseRecipeJson } from "../_shared/recipeFormat.ts";

const Body = z.object({ household_id: z.uuid().optional() }).nullish();
const MAX_FILES_PER_RUN = 20;

interface Result {
  imported: { file: string; title: string; recipe_id: string; image: boolean }[];
  attached: { recipe_id: string; title: string }[];
  failed: { file: string; error: string }[];
  skipped: number;
  warnings: string[];
}

const baseName = (name: string) => name.replace(/\.[^.]+$/, "");
const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

export default {
  fetch: withSupabase({ auth: ["user", "secret"] }, async (req, ctx) => {
    if (req.method !== "POST") return errorResponse(405, "method_not_allowed");
    const body = Body.safeParse(await req.json().catch(() => null));
    if (!body.success) return errorResponse(400, "invalid_input");
    const admin = ctx.supabaseAdmin as AdminClient;

    let householdId: string;
    let createdBy: string | null = null;
    if (ctx.authMode === "user") {
      const caller = await loadCaller(admin, ctx.userClaims!.id);
      if (!caller || caller.role !== "parent") return errorResponse(403, "not_parent");
      householdId = caller.household_id;
      createdBy = caller.id;
    } else {
      if (!body.data?.household_id) return errorResponse(400, "invalid_input");
      householdId = body.data.household_id;
    }

    try {
      return Response.json(await runImport(admin, householdId, createdBy));
    } catch (error) {
      if (error instanceof GoogleError) {
        console.error("drive-import Google error", error.message);
        return errorResponse(error.code === "not_configured" ? 503 : 502, `google_${error.code}`);
      }
      if (error instanceof Error && error.message === "missing_folders") return errorResponse(409, "missing_folders");
      console.error("drive-import failed", error);
      return errorResponse(500, "server_error");
    }
  }),
};

async function runImport(admin: AdminClient, householdId: string, createdBy: string | null): Promise<Result> {
  const drive = await driveFromEnv();
  const inbox = inboxFolderId();
  const children = await drive.listChildren(inbox);
  const result: Result = { imported: [], attached: [], failed: [], skipped: 0, warnings: [] };

  // Subfolders: look them up, or try to create them (a service account may not
  // be allowed to create anything in a personal Drive; then they must exist).
  const folder = async (name: string): Promise<string> => {
    const found = children.find((f) => f.mimeType === FOLDER_MIME && f.name.toLowerCase() === name.toLowerCase());
    if (found) return found.id;
    try {
      return (await drive.createFolder(inbox, name)).id;
    } catch {
      throw new Error("missing_folders");
    }
  };
  const importedFolder = await folder("Importerat");
  const failedFolder = await folder("Fel");

  const files = children.filter((f) => f.mimeType !== FOLDER_MIME);
  const jsonFiles = files.filter((f) => extension(f.name) === "json").slice(0, MAX_FILES_PER_RUN);
  const images = new Map(files.filter((f) => IMAGE_TYPES[extension(f.name)]).map((f) => [f.name.toLowerCase(), f]));

  const { data: logRows } = await admin
    .from("drive_import_log")
    .select("file_id, status")
    .eq("household_id", householdId)
    .in("file_id", jsonFiles.map((f) => f.id));
  const alreadyImported = new Set((logRows ?? []).filter((r) => r.status === "imported").map((r) => r.file_id));

  const moveQuietly = async (file: DriveFile, to: string) => {
    try {
      await drive.move(file.id, inbox, to);
    } catch (error) {
      console.error("Could not move", file.name, error);
      result.warnings.push(`Kunde inte flytta ${file.name}.`);
    }
  };
  const log = (file: DriveFile, status: "imported" | "failed", recipeId: string | null, message: string | null) =>
    admin.from("drive_import_log").upsert(
      { household_id: householdId, file_id: file.id, file_name: file.name, status, recipe_id: recipeId, message },
      { onConflict: "household_id,file_id" },
    );

  for (const file of jsonFiles) {
    if (alreadyImported.has(file.id)) {
      // Imported earlier but still in the inbox (the move failed then): try again.
      result.skipped++;
      await moveQuietly(file, importedFolder);
      continue;
    }

    const parsed = parseRecipeJson(new TextDecoder().decode(await drive.download(file.id, 1_000_000)));
    const image = (parsed.ok && parsed.imageFile ? images.get(parsed.imageFile.toLowerCase()) : undefined) ??
      [...images.values()].find((img) => baseName(img.name).toLowerCase() === baseName(file.name).toLowerCase());

    if (!parsed.ok) {
      await log(file, "failed", null, parsed.error);
      await moveQuietly(file, failedFolder);
      if (image) await moveQuietly(image, failedFolder);
      result.failed.push({ file: file.name, error: parsed.error });
      continue;
    }

    // Save the draft: recipe first, then its ingredients.
    const { data: recipe, error: recipeError } = await admin
      .from("recipes")
      .insert({ household_id: householdId, ...parsed.recipe, status: "draft", created_by: createdBy })
      .select("id")
      .single();
    if (recipeError) throw recipeError;
    if (parsed.ingredients.length) {
      const { error } = await admin
        .from("recipe_ingredients")
        .insert(parsed.ingredients.map((ingredient, position) => ({ ...ingredient, recipe_id: recipe.id, position })));
      if (error) {
        await admin.from("recipes").delete().eq("id", recipe.id);
        throw error;
      }
    }

    // The image is optional: a missing or broken image never stops the import.
    let hasImage = false;
    if (image) {
      try {
        const ext = extension(image.name);
        const path = `${householdId}/${recipe.id}.${ext === "jpeg" ? "jpg" : ext}`;
        const bytes = await drive.download(image.id, 5_000_000);
        const { error: uploadError } = await admin.storage
          .from("recipe-images")
          .upload(path, bytes, { contentType: IMAGE_TYPES[ext], upsert: true });
        if (uploadError) throw uploadError;
        await admin.from("recipes").update({ image_path: path }).eq("id", recipe.id);
        hasImage = true;
      } catch (error) {
        console.error("Image skipped", image.name, error);
        result.warnings.push(`Bilden ${image.name} kunde inte användas; receptet sparades utan bild.`);
      }
    }

    await log(file, "imported", recipe.id, null);
    await moveQuietly(file, importedFolder);
    if (image) await moveQuietly(image, importedFolder);
    result.imported.push({ file: file.name, title: parsed.recipe.title, recipe_id: recipe.id, image: hasImage });
  }

  // Images for recipes that already exist, then the list of those still without.
  // Problems here never undo or hide the recipe import above.
  try {
    const images = await attachRecipeImages(
      admin,
      drive,
      files,
      householdId,
      (file, to) => moveQuietly(file, to === "imported" ? importedFolder : failedFolder),
    );
    result.attached = images.attached;
    result.warnings.push(...images.warnings);

    const problem = await updateImageList(admin, drive, inbox, householdId);
    if (problem === "images_file_missing") {
      result.warnings.push(`Filen ${IMAGES_FILE_NAME} finns inte i inkorgsmappen på Drive, så recept utan bild kan inte listas (se guiden).`);
    } else if (problem === "images_file_wrong_type") {
      result.warnings.push(`${IMAGES_FILE_NAME} måste vara en vanlig textfil, inte ett Google-dokument.`);
    }
  } catch (error) {
    console.error("Recipe images failed", error);
    result.warnings.push("Bilderna till befintliga recept kunde inte hanteras. Försök igen.");
  }

  return result;
}
