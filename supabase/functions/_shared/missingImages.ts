// Images for recipes that were added from a link and have none. Fammis writes
// these recipes to missing-images.txt in the Drive inbox folder; an AI assistant
// creates each image and saves it in the same folder under the file name given
// in the list; drive-import then attaches the image to the existing recipe.
//
// The file is rewritten from the database every time, so it never holds
// recipes that have been deleted or have got an image in some other way.
import { type Drive, type DriveFile, GoogleError } from "./google.ts";
import type { AdminClient } from "./kid.ts";

export const IMAGES_FILE_NAME = "missing-images.txt";
export const IMAGE_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
const MAX_IMAGES_PER_RUN = 20;

// bild-<title>-<first 8 characters of the recipe id>.<extension>. Only the id
// is used for matching, so the title can change after the list was written.
const IMAGE_NAME = /^bild-(?:.*-)?([0-9a-f]{8})\.(webp|jpe?g|png)$/i;

export function imageFileName(recipe: { id: string; title: string }): string {
  const slug = recipe.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 50)
    .replace(/^-+|-+$/g, "");
  return `bild-${slug ? `${slug}-` : ""}${recipe.id.slice(0, 8)}.webp`;
}

/** The start of the recipe id in an image's file name, or null for other files. */
export function recipeKey(fileName: string): string | null {
  return IMAGE_NAME.exec(fileName)?.[1].toLowerCase() ?? null;
}

interface ListedRecipe {
  id: string;
  title: string;
  source_url: string;
  recipe_ingredients: { name: string; position: number }[];
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export function formatImageList(recipes: ListedRecipe[]): string {
  const intro = "Recept i Fammis som saknar bild. Fammis skriver om filen automatiskt, så ändra den inte.\n";
  if (!recipes.length) return `${intro}\nInga recept saknar bild just nu.\n`;
  const entries = recipes.map((recipe) => {
    const ingredients = [...recipe.recipe_ingredients]
      .sort((a, b) => a.position - b.position)
      .map((i) => oneLine(i.name));
    return [
      `Filnamn: ${imageFileName(recipe)}`,
      `Recept: ${oneLine(recipe.title)}`,
      ...(ingredients.length ? [`Ingredienser: ${ingredients.join(", ")}`] : []),
      `Länk: ${oneLine(recipe.source_url)}`,
    ].join("\n") + "\n";
  });
  return `${intro}\n${entries.join("\n")}`;
}

/** Rewrites the list. Returns an error code when the text file cannot be used. */
export async function updateImageList(
  admin: AdminClient,
  drive: Drive,
  inbox: string,
  householdId: string,
): Promise<"images_file_missing" | "images_file_wrong_type" | null> {
  const children = await drive.listChildren(inbox);
  const file = children.find((f) => f.name.toLowerCase() === IMAGES_FILE_NAME);
  if (!file) return "images_file_missing";
  if (file.mimeType.startsWith("application/vnd.google-apps")) return "images_file_wrong_type";

  const { data, error } = await admin
    .from("recipes")
    .select("id, title, source_url, recipe_ingredients(name, position)")
    .eq("household_id", householdId)
    .is("image_path", null)
    .not("source_url", "is", null)
    .order("created_at");
  if (error) throw error;

  // Leave out recipes whose image is already waiting to be imported.
  const waiting = new Set(children.map((f) => recipeKey(f.name)));
  const recipes = (data as ListedRecipe[]).filter((r) => !waiting.has(r.id.slice(0, 8)));
  await drive.updateContent(file.id, formatImageList(recipes));
  return null;
}

export interface AttachResult {
  attached: { recipe_id: string; title: string }[];
  warnings: string[];
}

/** Attaches images named as in the list to their recipes and moves the files. */
export async function attachRecipeImages(
  admin: AdminClient,
  drive: Drive,
  files: DriveFile[],
  householdId: string,
  move: (file: DriveFile, to: "imported" | "failed") => Promise<void>,
): Promise<AttachResult> {
  const result: AttachResult = { attached: [], warnings: [] };
  const images = files.filter((f) => recipeKey(f.name)).slice(0, MAX_IMAGES_PER_RUN);
  if (!images.length) return result;

  const { data: recipes, error } = await admin
    .from("recipes")
    .select("id, title, image_path")
    .eq("household_id", householdId);
  if (error) throw error;

  for (const image of images) {
    const recipe = recipes.find((r) => r.id.startsWith(recipeKey(image.name)!));
    if (!recipe) {
      result.warnings.push(`Receptet till bilden ${image.name} finns inte längre. Bilden flyttades till Fel.`);
      await move(image, "failed");
      continue;
    }
    if (recipe.image_path) {
      // Never replace an image that somebody has chosen.
      result.warnings.push(`${recipe.title} har redan en bild, så ${image.name} användes inte.`);
      await move(image, "imported");
      continue;
    }
    try {
      const ext = image.name.split(".").pop()!.toLowerCase();
      const path = `${householdId}/${recipe.id}.${ext === "jpeg" ? "jpg" : ext}`;
      const bytes = await drive.download(image.id, 5_000_000);
      const { error: uploadError } = await admin.storage
        .from("recipe-images")
        .upload(path, bytes, { contentType: IMAGE_TYPES[ext], upsert: true });
      if (uploadError) throw uploadError;
      const { error: updateError } = await admin.from("recipes").update({ image_path: path }).eq("id", recipe.id);
      if (updateError) throw updateError;
      recipe.image_path = path;
    } catch (error) {
      console.error("Recipe image skipped", image.name, error);
      if (error instanceof GoogleError && error.code === "too_large") {
        result.warnings.push(`Bilden ${image.name} är större än 5 MB och flyttades till Fel.`);
        await move(image, "failed");
      } else {
        result.warnings.push(`Bilden ${image.name} kunde inte användas. Försök igen.`);
      }
      continue;
    }
    result.attached.push({ recipe_id: recipe.id, title: recipe.title });
    await move(image, "imported");
  }
  return result;
}
