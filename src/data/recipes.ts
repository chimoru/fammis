import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { callFunction } from '../lib/functions.ts'
import { supabase } from '../lib/supabase.ts'
import type {
  IngredientInput,
  RecipeInput,
  RecipeListItem,
  RecipeWithDetails,
} from './types.ts'

export const RECIPE_IMAGES_BUCKET = 'recipe-images'
const SIGNED_URL_SECONDS = 60 * 60

const keys = {
  all: ['recipes'] as const,
  list: ['recipes', 'list'] as const,
  detail: (id: string) => ['recipes', 'detail', id] as const,
  imageUrls: ['recipe-image-urls'] as const,
}

/** All recipes (drafts and published) with their ratings, for the library. */
export function useRecipes() {
  return useQuery({
    queryKey: keys.list,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recipes')
        .select('*, recipe_ratings(member_id, rating)')
        .order('title')
      if (error) throw error
      return data as RecipeListItem[]
    },
  })
}

/** False only if the library, when already loaded, says that the recipe has no picture. */
export function useMayHaveImage(id: string | undefined): boolean {
  const recipe = useQueryClient()
    .getQueryData<RecipeListItem[]>(keys.list)
    ?.find((r) => r.id === id)
  return !recipe || !!recipe.image_path
}

/** One recipe with ingredients (in order) and ratings. */
export function useRecipe(id: string | undefined) {
  return useQuery({
    queryKey: keys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recipes')
        .select('*, recipe_ingredients(*), recipe_ratings(*)')
        .eq('id', id!)
        .order('position', { referencedTable: 'recipe_ingredients' })
        .maybeSingle()
      if (error) throw error
      return data as RecipeWithDetails | null
    },
  })
}

/**
 * Signed URLs for private recipe images (one request for many images).
 * Cached for most of their lifetime so lists do not refetch on every visit.
 */
export function useRecipeImageUrls(paths: (string | null)[]) {
  const unique = [...new Set(paths.filter((p): p is string => !!p))].sort()
  return useQuery({
    queryKey: [...keys.imageUrls, unique],
    enabled: unique.length > 0,
    // Keep the pictures on screen while the list is searched or filtered.
    placeholderData: keepPreviousData,
    staleTime: (SIGNED_URL_SECONDS - 10 * 60) * 1000,
    gcTime: (SIGNED_URL_SECONDS - 5 * 60) * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(RECIPE_IMAGES_BUCKET)
        .createSignedUrls(unique, SIGNED_URL_SECONDS)
      if (error) throw error
      const urls = new Map<string, string>()
      for (const item of data) {
        if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl)
      }
      return urls
    },
  })
}

/**
 * Updates the list on Google Drive of recipes without an image. Runs in the
 * background: saving a recipe must work without Drive, and "Hämta nya recept"
 * writes the same list and shows any problem.
 */
function refreshImageList() {
  callFunction('update-image-list', {}).catch(() => undefined)
}

/** What to do with the recipe image when saving. */
export type ImageChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'replace'; blob: Blob }

export interface SaveRecipeInput {
  householdId: string
  recipe: RecipeInput
  ingredients: IngredientInput[]
  /** The image path stored before this save (to delete or replace it). */
  previousImagePath: string | null
  image: ImageChange
}

export function useSaveRecipe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveRecipeInput): Promise<string> => {
      const { data: id, error } = await supabase.rpc('save_recipe', {
        p_recipe: input.recipe,
        p_ingredients: input.ingredients,
      })
      if (error) throw error
      const recipeId = id as string

      if (input.image.kind === 'replace') {
        const path = `${input.householdId}/${recipeId}.webp`
        const { error: uploadError } = await supabase.storage
          .from(RECIPE_IMAGES_BUCKET)
          .upload(path, input.image.blob, {
            upsert: true,
            contentType: 'image/webp',
            cacheControl: '60',
          })
        if (uploadError) throw uploadError
        await setImagePath(recipeId, path)
      } else if (input.image.kind === 'remove' && input.previousImagePath) {
        await supabase.storage.from(RECIPE_IMAGES_BUCKET).remove([input.previousImagePath])
        await setImagePath(recipeId, null)
      }
      return recipeId
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all })
      queryClient.invalidateQueries({ queryKey: keys.imageUrls })
      refreshImageList()
    },
  })
}

async function setImagePath(recipeId: string, path: string | null) {
  const { error } = await supabase.from('recipes').update({ image_path: path }).eq('id', recipeId)
  if (error) throw error
}

export function useDeleteRecipe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (recipe: { id: string; image_path: string | null }) => {
      // Remove the image first so it never outlives its recipe.
      if (recipe.image_path) {
        const { error } = await supabase.storage.from(RECIPE_IMAGES_BUCKET).remove([recipe.image_path])
        if (error) throw error
      }
      const { error } = await supabase.from('recipes').delete().eq('id', recipe.id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all })
      refreshImageList()
    },
  })
}

/** Sets (1–5) or clears (null) one member's rating of a recipe. */
export function useSetRating() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      recipeId: string
      memberId: string
      rating: number | null
      ratedBy: string
    }) => {
      if (input.rating === null) {
        const { error } = await supabase
          .from('recipe_ratings')
          .delete()
          .eq('recipe_id', input.recipeId)
          .eq('member_id', input.memberId)
        if (error) throw error
      } else {
        const { error } = await supabase.from('recipe_ratings').upsert({
          recipe_id: input.recipeId,
          member_id: input.memberId,
          rating: input.rating,
          rated_by: input.ratedBy,
        })
        if (error) throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all }),
  })
}
