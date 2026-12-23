import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays } from 'date-fns'
import { fromDateKey, toDateKey } from '../lib/week.ts'
import { supabase } from '../lib/supabase.ts'
import { buildShoppingItems, type PlannedDinner } from './shoppingList.ts'
import type { MealPlanEntryWithRecipe } from './types.ts'

const keys = {
  week: (weekStart: string) => ['meal-plan', weekStart] as const,
  all: ['meal-plan'] as const,
}

function weekEnd(weekStart: string): string {
  return toDateKey(addDays(fromDateKey(weekStart), 6))
}

/** The planned dinners of one week (Monday weekStart … Sunday). */
export function useMealPlan(weekStart: string) {
  return useQuery({
    queryKey: keys.week(weekStart),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('meal_plan_entries')
        .select('*, recipe:recipes(id, title, servings, time_minutes, image_path)')
        .gte('date', weekStart)
        .lte('date', weekEnd(weekStart))
      if (error) throw error
      return data as MealPlanEntryWithRecipe[]
    },
  })
}

export interface SetEntryInput {
  householdId: string
  date: string
  recipeId: string | null
  freeText: string | null
  servings: number | null
}

/** Sets the dinner for a day (one row per household and date). */
export function useSetMealPlanEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: SetEntryInput) => {
      const { error } = await supabase.from('meal_plan_entries').upsert(
        {
          household_id: input.householdId,
          date: input.date,
          recipe_id: input.recipeId,
          free_text: input.freeText,
          servings: input.servings,
        },
        { onConflict: 'household_id,date' },
      )
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}

export function useClearMealPlanEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('meal_plan_entries').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}

interface PlannedRow {
  date: string
  servings: number | null
  recipe: {
    id: string
    title: string
    servings: number | null
    recipe_ingredients: PlannedDinner['ingredients']
  } | null
}

/**
 * Generates a shopping list from the week's planned recipes and saves it in one
 * transaction. Returns the new list's id.
 */
export function useCreateShoppingListFromWeek() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { weekStart: string; title: string }) => {
      const { data, error } = await supabase
        .from('meal_plan_entries')
        .select('date, servings, recipe:recipes(id, title, servings, recipe_ingredients(amount, unit, name, note))')
        .gte('date', input.weekStart)
        .lte('date', weekEnd(input.weekStart))
        .not('recipe_id', 'is', null)
        .order('date')
      if (error) throw error

      const dinners: PlannedDinner[] = (data as unknown as PlannedRow[])
        .filter((row) => row.recipe)
        .map((row) => ({
          date: row.date,
          recipeId: row.recipe!.id,
          recipeTitle: row.recipe!.title,
          servings: row.servings,
          recipeServings: row.recipe!.servings,
          ingredients: row.recipe!.recipe_ingredients,
        }))
      const items = buildShoppingItems(dinners)

      const { data: id, error: rpcError } = await supabase.rpc('create_shopping_list', {
        p_week_start: input.weekStart,
        p_title: input.title,
        p_items: items,
      })
      if (rpcError) throw rpcError
      return id as string
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shopping-lists'] }),
  })
}
