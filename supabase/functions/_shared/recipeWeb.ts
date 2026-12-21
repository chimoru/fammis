// Reads a recipe from a web page's schema.org Recipe (JSON-LD) and turns the
// ingredient lines into amount / unit / name with a simple parser (PLAN.md 7.2).
// No dependencies, so it runs in Deno and can be tested on its own.
import { type IngredientFields, normalizeTags, type RecipeFields } from "./recipeFormat.ts";

// ---------------------------------------------------------------------------
// Ingredient lines: "1 ½ dl mjölk", "2 klyftor vitlök, rivna", "salt och peppar"
// ---------------------------------------------------------------------------

/** Synonyms and plurals → the app's units (PLAN.md 7.2). */
const UNIT_ALIASES: Record<string, string> = {
  st: "st", "st.": "st", styck: "st", stycken: "st",
  g: "g", gr: "g", gram: "g",
  kg: "kg", kilo: "kg",
  ml: "ml", dl: "dl", l: "l", liter: "l",
  tsk: "tsk", "tsk.": "tsk", tesked: "tsk", teskedar: "tsk",
  msk: "msk", "msk.": "msk", matsked: "msk", matskedar: "msk",
  krm: "krm", kryddmått: "krm",
  nypa: "nypa", nypor: "nypa",
  "förp": "förp", "förp.": "förp", förpackning: "förp", förpackningar: "förp", paket: "förp",
  burk: "burk", burkar: "burk",
  klyfta: "klyfta", klyftor: "klyfta",
};

/** Units that are converted to an app unit: hg → 100 g, cl → 10 ml. */
const SCALED_UNITS: Record<string, { unit: string; factor: number }> = {
  hg: { unit: "g", factor: 100 },
  cl: { unit: "ml", factor: 10 },
};

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** Parses "1", "1,5", "1/2", "2 1/2", "½", "1 ½", "1½", "2-3" (first number), "ca 400". */
function parseLeadingAmount(text: string): { amount: number; rest: string } | null {
  const fractionChars = Object.keys(FRACTIONS).join("");
  const pattern = new RegExp(
    `^(?:ca\\.?\\s+|cirka\\s+|ungefär\\s+)?` + // "ca 400 g"
      `(?:(\\d+(?:[.,]\\d+)?)(?:\\s*\\/\\s*(\\d+))?)?` + // "1", "1,5", "1/2"
      `(?:\\s+(\\d+)\\s*\\/\\s*(\\d+))?` + // mixed number: "2 1/2"
      `\\s*([${fractionChars}])?` + // "½", "1 ½", "1½"
      `(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?` + // "2-3": keep the first number
      `(?=\\s|$|[a-zåäö])`,
    "i",
  );
  const match = text.match(pattern);
  if (!match || (!match[1] && !match[5])) return null;
  let amount = 0;
  if (match[1]) {
    const whole = Number(match[1].replace(",", "."));
    amount = match[2] ? whole / Number(match[2]) : whole;
  }
  if (match[3] && match[4]) amount += Number(match[3]) / Number(match[4]);
  if (match[5]) amount += FRACTIONS[match[5]];
  if (!Number.isFinite(amount)) return null;
  return { amount: Math.round(amount * 1000) / 1000, rest: text.slice(match[0].length).trim() };
}

export function parseIngredientLine(line: string): IngredientFields {
  let text = cleanText(line);
  let amount: number | null = null;
  let unit: string | null = null;

  const leading = parseLeadingAmount(text);
  if (leading) {
    amount = leading.amount;
    text = leading.rest;
    const word = text.split(/\s+/)[0]?.toLowerCase() ?? "";
    if (UNIT_ALIASES[word]) {
      unit = UNIT_ALIASES[word];
      text = text.slice(word.length).trim();
    } else if (SCALED_UNITS[word]) {
      unit = SCALED_UNITS[word].unit;
      amount = Math.round(amount * SCALED_UNITS[word].factor * 1000) / 1000;
      text = text.slice(word.length).trim();
    }
  }

  // "vitlök, rivna" / "krossade tomater (400 g)" → note
  let note: string | null = null;
  const paren = text.match(/^(.*?)\s*\((.+)\)\s*$/);
  if (paren && paren[1]) {
    text = paren[1];
    note = paren[2];
  }
  const comma = text.indexOf(",");
  if (comma > 0) {
    const extra = text.slice(comma + 1).trim();
    text = text.slice(0, comma).trim();
    note = note ? `${extra}, ${note}` : extra || null;
  }

  const name = text.trim() || cleanText(line);
  return { amount, unit, name: name.slice(0, 200), note: note?.slice(0, 200) || null, group_name: null };
}

// ---------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

/** All JSON-LD blocks of a page. Invalid blocks are skipped. */
export function extractJsonLd(html: string): unknown[] {
  const blocks: unknown[] = [];
  // Some sites write the "+" as an HTML entity: type="application/ld&#x2B;json".
  const pattern =
    /<script[^>]*type\s*=\s*["']application\/ld(?:\+|&#x2B;|&#43;)json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(pattern)) {
    try {
      blocks.push(JSON.parse(match[1].trim()));
    } catch {
      // Some sites have broken JSON-LD; ignore that block.
    }
  }
  return blocks;
}

function isRecipe(node: unknown): node is Json {
  if (!node || typeof node !== "object") return false;
  const type = (node as Json)["@type"];
  return type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"));
}

/** Finds the first schema.org Recipe, also inside arrays and "@graph". */
export function findRecipe(blocks: unknown[]): Json | null {
  const queue = [...blocks];
  while (queue.length) {
    const node = queue.shift();
    if (Array.isArray(node)) queue.push(...node);
    else if (node && typeof node === "object") {
      if (isRecipe(node)) return node;
      const graph = (node as Json)["@graph"];
      if (graph) queue.push(graph);
      const main = (node as Json).mainEntity;
      if (main) queue.push(main);
    }
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  aring: "å", Aring: "Å", auml: "ä", Auml: "Ä", ouml: "ö", Ouml: "Ö", eacute: "é", frac12: "½", frac14: "¼", frac34: "¾",
};

/** Strips HTML tags and decodes common entities; collapses whitespace. */
export function cleanText(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name] ?? all)
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}

/** ISO 8601 duration ("PT1H30M") → minutes. */
export function parseDurationMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;
  const minutes = Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0) + Math.round(Number(match[4] ?? 0) / 60);
  return minutes > 0 ? minutes : null;
}

function firstNumber(value: unknown): number | null {
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === "number" && v > 0) return Math.round(v);
    if (typeof v === "string") {
      const match = v.match(/\d+/);
      if (match) return Number(match[0]);
    }
  }
  return null;
}

function texts(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(texts);
  return [];
}

/** recipeInstructions can be a string, strings, HowToStep or HowToSection. */
function instructionSteps(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === "string") {
    return value.split(/\n+|(?<=\.)\s+(?=\d+\.\s)/).map(cleanText).filter(Boolean);
  }
  if (Array.isArray(value)) return value.flatMap(instructionSteps);
  if (typeof value === "object") {
    const node = value as Json;
    if (node.itemListElement) return instructionSteps(node.itemListElement);
    if (typeof node.text === "string") return [cleanText(node.text)];
    if (typeof node.name === "string") return [cleanText(node.name)];
  }
  return [];
}

export interface WebRecipe {
  recipe: RecipeFields;
  ingredients: IngredientFields[];
}

/** Converts a schema.org Recipe to the app's recipe fields. */
export function recipeFromJsonLd(node: Json, sourceUrl: string): WebRecipe | null {
  const title = typeof node.name === "string" ? cleanText(node.name) : "";
  if (!title) return null;

  const time =
    parseDurationMinutes(node.totalTime) ??
    ((parseDurationMinutes(node.prepTime) ?? 0) + (parseDurationMinutes(node.cookTime) ?? 0) || null);

  const keywords = texts(node.keywords).flatMap((k) => k.split(","));
  const categories = texts(node.recipeCategory).flatMap((c) => c.split(","));

  return {
    recipe: {
      title: title.slice(0, 200),
      source_url: sourceUrl,
      servings: firstNumber(node.recipeYield),
      time_minutes: time,
      steps: instructionSteps(node.recipeInstructions).slice(0, 100),
      tags: normalizeTags([...categories, ...keywords].map(cleanText)).slice(0, 15),
    },
    ingredients: texts(node.recipeIngredient)
      .map(cleanText)
      .filter(Boolean)
      .slice(0, 100)
      .map(parseIngredientLine),
  };
}
