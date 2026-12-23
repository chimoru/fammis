// Builds shopping list items from a week's planned recipes (PLAN.md 7.4):
// - scale each recipe by (planned servings / recipe servings)
// - merge rows with the same normalized name (lower case, trimmed)
// - add up amounts within a unit family: volume (krm, tsk, msk, ml, dl, l) and
//   weight (g, kg); show the result in a sensible unit
// - different families are never merged ("2 st lök" and "200 g lök" stay apart)
// - rows without an amount are listed without an amount
// - each item remembers which dinners it is for (used_in)

import type { ShoppingItemUse } from './types.ts'

export interface PlannedIngredient {
  amount: number | null
  unit: string | null
  name: string
  note: string | null
}

export interface PlannedDinner {
  /** "yyyy-MM-dd" */
  date: string
  recipeId: string
  recipeTitle: string
  /** Servings planned for the day (null = the recipe's own servings). */
  servings: number | null
  recipeServings: number | null
  ingredients: PlannedIngredient[]
}

export interface ShoppingItemInput {
  name: string
  amount: number | null
  unit: string | null
  note: string | null
  used_in: ShoppingItemUse[]
}

const VOLUME_ML: Record<string, number> = { krm: 1, tsk: 5, msk: 15, ml: 1, dl: 100, l: 1000 }
const WEIGHT_G: Record<string, number> = { g: 1, kg: 1000 }

type Family = 'volume' | 'weight' | 'other' | 'none'

interface Group {
  name: string
  family: Family
  /** In ml for volume, g for weight, otherwise in the row's own unit. */
  total: number
  /** Original unit for "other"; for volume/weight the units seen, to keep a single one. */
  units: Set<string>
  unitLabel: string | null
  notes: string[]
  uses: ShoppingItemUse[]
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

export function buildShoppingItems(dinners: PlannedDinner[]): ShoppingItemInput[] {
  const groups = new Map<string, Group>()

  for (const dinner of dinners) {
    const factor =
      dinner.servings && dinner.recipeServings ? dinner.servings / dinner.recipeServings : 1

    for (const ingredient of dinner.ingredients) {
      const nameKey = normalizeName(ingredient.name)
      if (!nameKey) continue
      const unit = ingredient.unit?.trim().toLowerCase() || null

      let family: Family
      let value = 0
      if (ingredient.amount === null) {
        family = 'none'
      } else if (unit && unit in VOLUME_ML) {
        family = 'volume'
        value = ingredient.amount * factor * VOLUME_ML[unit]
      } else if (unit && unit in WEIGHT_G) {
        family = 'weight'
        value = ingredient.amount * factor * WEIGHT_G[unit]
      } else {
        family = 'other'
        value = ingredient.amount * factor
      }

      const key = family === 'other' ? `${nameKey}|other|${unit ?? ''}` : `${nameKey}|${family}`
      let group = groups.get(key)
      if (!group) {
        group = {
          name: ingredient.name.trim(),
          family,
          total: 0,
          units: new Set(),
          unitLabel: family === 'other' ? (ingredient.unit?.trim() ?? null) : null,
          notes: [],
          uses: [],
        }
        groups.set(key, group)
      }
      group.total += value
      if (unit) group.units.add(unit)
      const note = ingredient.note?.trim()
      if (note && !group.notes.includes(note)) group.notes.push(note)
      addUse(group.uses, dinner, ingredient, factor)
    }
  }

  return [...groups.values()]
    .map((group) => {
      const { amount, unit } = displayAmount(group)
      return {
        name: group.name,
        amount,
        unit,
        note: group.notes.length ? group.notes.join(', ') : null,
        used_in: group.uses,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'))
}

/** Adds a dinner to an item, or to its amount if the recipe lists the ingredient twice. */
function addUse(uses: ShoppingItemUse[], dinner: PlannedDinner, ingredient: PlannedIngredient, factor: number) {
  const amount = ingredient.amount === null ? null : round(ingredient.amount * factor)
  const unit = ingredient.unit?.trim() || null
  const same = uses.find((use) => use.date === dinner.date && use.unit === unit)
  if (!same) {
    uses.push({ recipe_id: dinner.recipeId, title: dinner.recipeTitle, date: dinner.date, amount, unit })
  } else if (amount !== null) {
    same.amount = round((same.amount ?? 0) + amount)
  }
}

function displayAmount(group: Group): { amount: number | null; unit: string | null } {
  switch (group.family) {
    case 'none':
      return { amount: null, unit: null }
    case 'other':
      return { amount: round(group.total), unit: group.unitLabel }
    case 'volume': {
      // All rows used the same unit: keep it ("2 msk" stays "2 msk").
      if (group.units.size === 1) {
        const [unit] = group.units
        return { amount: round(group.total / VOLUME_ML[unit]), unit }
      }
      return bestVolume(group.total)
    }
    case 'weight': {
      if (group.units.size === 1) {
        const [unit] = group.units
        return { amount: round(group.total / WEIGHT_G[unit]), unit }
      }
      return group.total >= 1000
        ? { amount: round(group.total / 1000), unit: 'kg' }
        : { amount: round(group.total), unit: 'g' }
    }
  }
}

/** Picks a kitchen-friendly unit for a volume in ml. */
function bestVolume(ml: number): { amount: number; unit: string } {
  if (ml >= 1000) return { amount: round(ml / 1000), unit: 'l' }
  if (ml >= 50) return { amount: round(ml / 100), unit: 'dl' }
  if (ml >= 15 && isMultiple(ml, 15)) return { amount: round(ml / 15), unit: 'msk' }
  if (ml >= 5) return { amount: round(ml / 5), unit: 'tsk' }
  return { amount: round(ml), unit: 'krm' }
}

function isMultiple(value: number, of: number): boolean {
  const ratio = value / of
  return Math.abs(ratio - Math.round(ratio)) < 1e-9
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
