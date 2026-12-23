import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays } from 'date-fns'
import { fromDateKey, toDateKey } from '../lib/week.ts'
import { supabase } from '../lib/supabase.ts'
import { buildShoppingItems, type PlannedDinner } from './shoppingList.ts'
import type { MealPlanEntryWithRecipe } from './types.ts'

const keys = {
  week: (weekStart: string) => ['meal-plan', weekStart] as const,
  all: ['meal-plan'] as const,
  swap: ['meal-plan-swap'] as const,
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

interface SwapInput {
  weekStart: string
  from: string
  to: string
}

/** The week with the dinners of two days swapped. Doing it twice gives the original back. */
function swapDays(entries: MealPlanEntryWithRecipe[], from: string, to: string): MealPlanEntryWithRecipe[] {
  const a = entries.find((e) => e.date === from)
  const b = entries.find((e) => e.date === to)
  // Rows stay on their day and trade content, like in the database.
  const withContentOf = (row: MealPlanEntryWithRecipe, other: MealPlanEntryWithRecipe) => ({
    ...other,
    id: row.id,
    date: row.date,
  })
  return entries.map((e) => {
    if (a && b) return e === a ? withContentOf(a, b) : e === b ? withContentOf(b, a) : e
    if (e === a) return { ...e, date: to }
    if (e === b) return { ...e, date: from }
    return e
  })
}

/** Swaps the dinners of two days, or moves a dinner to an empty day. Shown at once. */
export function useSwapMealPlanDays() {
  const queryClient = useQueryClient()
  const swapInCache = ({ weekStart, from, to }: SwapInput) =>
    queryClient.setQueryData<MealPlanEntryWithRecipe[]>(keys.week(weekStart), (old) => old && swapDays(old, from, to))

  return useMutation({
    mutationKey: keys.swap,
    // One at a time, in order, when several swaps are made quickly.
    scope: { id: 'meal-plan-swap' },
    mutationFn: async ({ from, to }: SwapInput) => {
      // Read the days again: the other parent may have changed them.
      const { data, error } = await supabase
        .from('meal_plan_entries')
        .select('id, household_id, date, recipe_id, free_text, servings')
        .in('date', [from, to])
      if (error) throw error
      const a = data.find((row) => row.date === from)
      const b = data.find((row) => row.date === to)
      if (!a) return
      if (!b) {
        const { error: moveError } = await supabase.from('meal_plan_entries').update({ date: to }).eq('id', a.id)
        if (moveError) throw moveError
        return
      }
      const content = ({ household_id, recipe_id, free_text, servings }: typeof a) => ({
        household_id,
        recipe_id,
        free_text,
        servings,
      })
      // Both days in one statement, so a dinner can never get lost halfway.
      const { error: swapError } = await supabase.from('meal_plan_entries').upsert(
        [
          { ...content(b), date: from },
          { ...content(a), date: to },
        ],
        { onConflict: 'household_id,date' },
      )
      if (swapError) throw swapError
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: keys.week(input.weekStart) })
      swapInCache(input)
    },
    onError: (_error, input) => {
      swapInCache(input)
    },
    onSettled: () => {
      // Wait for the last swap, or the list would jump back for a moment.
      if (queryClient.isMutating({ mutationKey: keys.swap }) === 1) {
        return queryClient.invalidateQueries({ queryKey: keys.all })
      }
    },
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
