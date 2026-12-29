// Row types for the tables used by the app (kept by hand; small schema).

export type MemberRole = 'parent' | 'child'

/** Seasonal look of the kids' screens. */
export type KidTheme = 'christmas'

export interface Household {
  id: string
  name: string
  kid_theme: KidTheme | null
  created_at: string
}

export interface Member {
  id: string
  household_id: string
  user_id: string | null
  display_name: string
  role: MemberRole
  avatar_emoji: string | null
  /** Pixel-art avatar key (src/data/avatars.ts); preferred over avatar_emoji. */
  avatar: string | null
  color: string | null
  sort_order: number
  created_at: string
}

export interface MemberWithHousehold extends Member {
  household: Household
}

export type RecipeStatus = 'draft' | 'published'

export interface Recipe {
  id: string
  household_id: string
  title: string
  source_url: string | null
  servings: number | null
  time_minutes: number | null
  steps: string[]
  tags: string[]
  image_path: string | null
  status: RecipeStatus
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface RecipeIngredient {
  id: string
  recipe_id: string
  position: number
  amount: number | null
  unit: string | null
  name: string
  note: string | null
  group_name: string | null
}

export interface RecipeRating {
  recipe_id: string
  member_id: string
  rating: number
  rated_by: string | null
}

export interface RecipeListItem extends Recipe {
  recipe_ratings: Pick<RecipeRating, 'member_id' | 'rating'>[]
}

export interface RecipeWithDetails extends Recipe {
  recipe_ingredients: RecipeIngredient[]
  recipe_ratings: RecipeRating[]
}

export interface PantryStaple {
  id: string
  household_id: string
  name: string
  created_at: string
}

/** Recipe fields as edited in the form or read from imported JSON. */
export interface RecipeInput {
  id?: string
  title: string
  source_url: string | null
  servings: number | null
  time_minutes: number | null
  steps: string[]
  tags: string[]
  status?: RecipeStatus
}

export interface IngredientInput {
  amount: number | null
  unit: string | null
  name: string
  note: string | null
  group_name: string | null
}

export interface MealPlanEntry {
  id: string
  household_id: string
  date: string
  recipe_id: string | null
  free_text: string | null
  servings: number | null
  created_at: string
}

export interface MealPlanEntryWithRecipe extends MealPlanEntry {
  recipe: Pick<Recipe, 'id' | 'title' | 'servings' | 'time_minutes' | 'image_path'> | null
}

export interface ShoppingList {
  id: string
  household_id: string
  week_start: string | null
  title: string
  created_at: string
}

/** A planned dinner that a shopping list item is for (copied when the list is created). */
export interface ShoppingItemUse {
  recipe_id: string
  title: string
  /** "yyyy-MM-dd" */
  date: string
  /** What this dinner needs, scaled to the planned servings. */
  amount: number | null
  unit: string | null
}

export interface ShoppingListItem {
  id: string
  list_id: string
  name: string
  amount: number | null
  unit: string | null
  note: string | null
  checked: boolean
  source: 'plan' | 'manual'
  position: number
  /** Null for own items and lists created before this was saved. */
  used_in: ShoppingItemUse[] | null
  created_at: string
}

export interface ShoppingListWithItems extends ShoppingList {
  shopping_list_items: ShoppingListItem[]
}

export type TaskRecurrence = 'daily' | 'weekly' | 'once'
/** 'failed' is only used for the parts of a super task. */
export type TaskStatus = 'todo' | 'pending' | 'approved' | 'failed'

/** The part of the day a task belongs to; names and order in dayParts.ts. */
export type DayPart = 'morning' | 'day' | 'after_school' | 'evening'

export interface Task {
  id: string
  household_id: string
  member_id: string
  title: string
  emoji: string | null
  points: number
  recurrence: TaskRecurrence
  /** ISO weekdays for daily tasks: 1 = Monday … 7 = Sunday. */
  weekdays: number[]
  once_date: string | null
  /** All chosen days in a week must be approved, then the points are given once. */
  is_super: boolean
  /** Monday of the only week a daily or weekly task exists; null = repeats every week. */
  only_week: string | null
  /** Section in the child's day. Not used for weekly tasks. */
  day_part: DayPart
  active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface TaskInstance {
  id: string
  household_id: string
  task_id: string
  member_id: string
  due_date: string
  status: TaskStatus
  completed_at: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  points_awarded: number | null
  rejected_count: number
  created_at: string
}

export interface TaskInstanceWithTask extends TaskInstance {
  task: Pick<Task, 'id' | 'title' | 'emoji' | 'points' | 'recurrence' | 'is_super' | 'only_week' | 'day_part'>
}

export interface AllowanceSettings {
  member_id: string
  weekly_amount: number
  points_goal: number
  active: boolean
  updated_by: string | null
  updated_at: string
}

export interface AllowanceWeek {
  member_id: string
  week_start: string
  points: number
  amount: number
  goal: number
  reached: boolean
  paid_at: string | null
  paid_by: string | null
  created_at: string
}
