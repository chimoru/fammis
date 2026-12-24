import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, eachDayOfInterval } from 'date-fns'
import { fromDateKey, toDateKey } from '../lib/week.ts'
import { supabase } from '../lib/supabase.ts'
import { buildShoppingItems, type PlannedDinner } from './shoppingList.ts'
import type { MealPlanEntryWithRecipe } from './types.ts'

const keys = {
  week: (weekStart: string) => ['meal-plan', weekStart] as const,
  all: ['meal-plan'] as const,
  move: ['meal-plan-move'] as const,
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

/** Empties a day. By date, as a row's id can be out of date just after a move. */
export function useClearMealPlanEntry() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (date: string) => {
      const { error } = await supabase.from('meal_plan_entries').delete().eq('date', date)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}

interface MoveInput {
  weekStart: string
  from: string
  to: string
}

/**
 * Moves the dinner on `from` to `to`; the days in between shift one step the other way.
 * Returns every day from the first to the last affected one with its new content
 * (undefined = empty). Moving back from `to` to `from` gives the original order.
 */
function shiftDays<T extends { date: string }>(entries: T[], from: string, to: string): { date: string; content?: T }[] {
  const [first, last] = from < to ? [from, to] : [to, from]
  const dates = eachDayOfInterval({ start: fromDateKey(first), end: fromDateKey(last) }).map(toDateKey)
  const contents = dates.map((date) => entries.find((e) => e.date === date))
  const [moved] = contents.splice(dates.indexOf(from), 1)
  contents.splice(dates.indexOf(to), 0, moved)
  return dates.map((date, i) => ({ date, content: contents[i] }))
}

/** Moves a dinner to another day of the week; the days in between shift. Shown at once. */
export function useMoveMealPlanEntry() {
  const queryClient = useQueryClient()
  const moveInCache = (weekStart: string, from: string, to: string) =>
    queryClient.setQueryData<MealPlanEntryWithRecipe[]>(keys.week(weekStart), (old) => {
      if (!old) return old
      const days = shiftDays(old, from, to)
      return [
        ...old.filter((e) => !days.some((d) => d.date === e.date)),
        ...days.flatMap(({ date, content }) => (content ? [{ ...content, date }] : [])),
      ]
    })

  return useMutation({
    mutationKey: keys.move,
    // One at a time, in order, when several moves are made quickly.
    scope: { id: 'meal-plan-move' },
    mutationFn: async ({ from, to }: MoveInput) => {
      // Read the days again: the other parent may have changed them.
      const { data, error } = await supabase
        .from('meal_plan_entries')
        .select('household_id, date, recipe_id, free_text, servings')
        .gte('date', from < to ? from : to)
        .lte('date', from < to ? to : from)
      if (error) throw error
      const moved = data.find((row) => row.date === from)
      if (!moved) return
      // All days in one statement, so a dinner can never get lost halfway. An empty day
      // becomes a row without content, like when a planned recipe is deleted.
      const { error: moveError } = await supabase.from('meal_plan_entries').upsert(
        shiftDays(data, from, to).map(({ date, content }) => ({
          household_id: moved.household_id,
          date,
          recipe_id: content?.recipe_id ?? null,
          free_text: content?.free_text ?? null,
          servings: content?.servings ?? null,
        })),
        { onConflict: 'household_id,date' },
      )
      if (moveError) throw moveError
    },
    onMutate: async ({ weekStart, from, to }) => {
      await queryClient.cancelQueries({ queryKey: keys.week(weekStart) })
      moveInCache(weekStart, from, to)
    },
    onError: (_error, { weekStart, from, to }) => {
      moveInCache(weekStart, to, from)
    },
    onSettled: () => {
      // Wait for the last move, or the list would jump back for a moment.
      if (queryClient.isMutating({ mutationKey: keys.move }) === 1) {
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
