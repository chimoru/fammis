// Row types for the tables used by the app (kept by hand; small schema).

export type MemberRole = 'parent' | 'child'

export interface Household {
  id: string
  name: string
  created_at: string
}

export interface Member {
  id: string
  household_id: string
  user_id: string | null
  display_name: string
  role: MemberRole
  avatar_emoji: string | null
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
