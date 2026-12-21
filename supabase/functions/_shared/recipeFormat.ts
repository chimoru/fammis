import { z } from 'zod'

// Recipe JSON format from PLAN.md, appendix A. Shared by the app (pasted JSON,
// src/data/recipeJson.ts re-exports it) and the Edge Functions (Drive import),
// so the rules live in one place. Only "title" is required; unknown fields are
// ignored; "grupp" is accepted for "group". Depends on zod only.

export interface RecipeFields {
  title: string
  source_url: string | null
  servings: number | null
  time_minutes: number | null
  steps: string[]
  tags: string[]
}

export interface IngredientFields {
  amount: number | null
  unit: string | null
  name: string
  note: string | null
  group_name: string | null
}

/** Lower-case, trimmed, unique tags. */
export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))]
}

const optionalText = z.string().nullish()

const IngredientJson = z.object({
  amount: z.number().nonnegative().nullish(),
  unit: optionalText,
  name: z.string().trim().min(1),
  note: optionalText,
  group: optionalText,
  grupp: optionalText,
})

const RecipeJson = z.object({
  title: z.string().trim().min(1),
  source_url: optionalText,
  servings: z.number().int().positive().nullish(),
  time_minutes: z.number().int().positive().nullish(),
  ingredients: z.array(IngredientJson).nullish(),
  steps: z.array(z.string()).nullish(),
  tags: z.array(z.string()).nullish(),
  // Only used for Drive imports; ignored for pasted JSON.
  image_file: optionalText,
})

export type ParsedRecipe =
  | { ok: true; recipe: RecipeFields; ingredients: IngredientFields[]; imageFile: string | null }
  | { ok: false; error: string }

const emptyToNull = (value: string | null | undefined) => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export function parseRecipeJson(text: string): ParsedRecipe {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Texten är inte giltig JSON. Kontrollera att allt kom med när du kopierade.' }
  }
  return parseRecipeObject(raw)
}

/** Same as parseRecipeJson, for an already parsed value. */
export function parseRecipeObject(raw: unknown): ParsedRecipe {
  const result = RecipeJson.safeParse(raw, { reportInput: true })
  if (!result.success) {
    return { ok: false, error: describeIssues(result.error.issues) }
  }

  const data = result.data
  return {
    ok: true,
    recipe: {
      title: data.title,
      source_url: emptyToNull(data.source_url),
      servings: data.servings ?? null,
      time_minutes: data.time_minutes ?? null,
      steps: (data.steps ?? []).map((s) => s.trim()).filter(Boolean),
      tags: normalizeTags(data.tags ?? []),
    },
    ingredients: (data.ingredients ?? []).map((i) => ({
      amount: i.amount ?? null,
      unit: emptyToNull(i.unit),
      name: i.name,
      note: emptyToNull(i.note),
      group_name: emptyToNull(i.group ?? i.grupp),
    })),
    imageFile: emptyToNull(data.image_file),
  }
}

function describeIssues(issues: z.core.$ZodIssue[]): string {
  const lines = issues.slice(0, 5).map((issue) => {
    // e.g. ingredients[2].amount (1-based for people)
    const path = issue.path.length
      ? issue.path.map((p, i) => (typeof p === 'number' ? `[${p + 1}]` : `${i ? '.' : ''}${String(p)}`)).join('')
      : 'receptet'
    switch (issue.code) {
      case 'invalid_type':
        return issue.input === undefined ? `"${path}" saknas.` : `"${path}" har fel typ (förväntade ${issue.expected}).`
      case 'too_small':
        return `"${path}" är för litet eller tomt.`
      default:
        return `"${path}" är ogiltigt.`
    }
  })
  return `JSON-texten följer inte receptformatet: ${lines.join(' ')}`
}
